#!/usr/bin/env node

// Copies the managed nacl_neo4j server from .codex/config.toml to .mcp.json.
// The shared bootstrap has already verified that entry; this script only
// translates it for Claude Code. Without --confirmation it changes nothing.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { SERVER_ID, inspectCodexConfig, renderManagedBlock } from "./codex-config-contract.mjs";

const require = createRequire(import.meta.url);
const { parse: parseToml } = require("./vendor/smol-toml-1.7.0.cjs");
const CONTRACT = "nacl-bb-claude-mcp-v1";

class Blocked extends Error {}

function emit(value) {
  process.stdout.write(`${JSON.stringify({ contract: CONTRACT, ...value }, null, 2)}\n`);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseArguments(argv) {
  const selected = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    if (!new Set(["--project-root", "--confirmation"]).has(key) || index + 1 >= argv.length) throw new Blocked("ARGUMENT_INVALID");
    selected[key.slice(2)] = argv[index + 1];
  }
  return selected;
}

function canonicalRoot(value) {
  if (!value || !path.isAbsolute(value)) throw new Blocked("PROJECT_ROOT_NOT_ABSOLUTE");
  let root;
  try { root = realpathSync(value); } catch { throw new Blocked("PROJECT_ROOT_UNAVAILABLE"); }
  if (root !== path.resolve(value)) throw new Blocked("PROJECT_ROOT_NOT_CANONICAL");
  return root;
}

// Returns null when the file is absent. Symlinks could redirect a write.
function readRegular(filename, code) {
  let metadata;
  try { metadata = lstatSync(filename); } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Blocked(code);
  return readFileSync(filename, "utf8");
}

function verifiedServer(root) {
  const configDir = path.join(root, ".codex");
  if (existsSync(configDir) && lstatSync(configDir).isSymbolicLink()) throw new Blocked("CODEX_CONFIG_DIR_UNSAFE");
  const source = readRegular(path.join(configDir, "config.toml"), "CODEX_CONFIG_UNSAFE");
  if (source === null) throw new Blocked("GRAPH_NOT_BOOTSTRAPPED");
  let server;
  try { server = parseToml(source).mcp_servers?.[SERVER_ID]; } catch { throw new Blocked("CODEX_CONFIG_MALFORMED"); }
  if (!server) throw new Blocked("GRAPH_NOT_BOOTSTRAPPED");

  const launcher = path.join(root, "graph-infra", "scripts", "nacl-neo4j-mcp-launcher.mjs");
  const binary = path.join(root, "graph-infra", "bin", process.platform === "win32" ? "neo4j-mcp.exe" : "neo4j-mcp");
  const uri = server.env?.NEO4J_URI;
  const database = server.env?.NEO4J_DATABASE;
  if (typeof server.command !== "string" || !path.isAbsolute(server.command)) throw new Blocked("CODEX_MCP_CONFIG_CONFLICT");
  if (!/^bolt:\/\/(?:localhost|127\.0\.0\.1):[0-9]{4,5}$/.test(uri ?? "") || typeof database !== "string") throw new Blocked("CODEX_MCP_CONFIG_CONFLICT");
  // Re-rendering proves the entry is exactly what the shared bootstrap writes.
  const expected = renderManagedBlock({ node: server.command, launcher, binary, uri, database });
  const inspected = inspectCodexConfig(source, expected);
  if (inspected.state !== "reusable") throw new Blocked(inspected.code ?? "CODEX_MCP_CONFIG_CONFLICT");
  if (readRegular(launcher, "PROJECT_LAUNCHER_UNSAFE") === null || !existsSync(binary)) throw new Blocked("PARTIAL_GRAPH_STATE");
  return {
    command: server.command,
    args: [launcher, "--binary", binary],
    env: { NEO4J_URI: uri, NEO4J_USERNAME: "neo4j", NEO4J_DATABASE: database, NEO4J_TELEMETRY: "false" },
  };
}

function claudeConfig(source, server) {
  if (source === null) return { state: "absent", document: { mcpServers: { [SERVER_ID]: server } } };
  let document;
  try { document = JSON.parse(source); } catch { throw new Blocked("CLAUDE_CONFIG_MALFORMED"); }
  if (!isRecord(document) || (document.mcpServers !== undefined && !isRecord(document.mcpServers))) throw new Blocked("CLAUDE_CONFIG_MALFORMED");
  const servers = document.mcpServers ?? {};
  if (Object.hasOwn(servers, SERVER_ID)) {
    const { type = "stdio", ...existing } = isRecord(servers[SERVER_ID]) ? servers[SERVER_ID] : {};
    if (type !== "stdio" || !isDeepStrictEqual(existing, server)) throw new Blocked("CLAUDE_MCP_CONFIG_CONFLICT");
    return { state: "reusable", document };
  }
  return { state: "merge-safe", document: { ...document, mcpServers: { ...servers, [SERVER_ID]: server } } };
}

function isTracked(root) {
  return spawnSync("git", ["-C", root, "ls-files", "--error-unmatch", "--", ".mcp.json"], { stdio: "ignore" }).status === 0;
}

function replaceFile(filename, previous, next, code, mode) {
  const temporary = `${filename}.nacl-${process.pid}.tmp`;
  try {
    writeFileSync(temporary, next, { encoding: "utf8", mode, flag: "wx" });
    if (readRegular(filename, code) !== previous) throw new Blocked("PLAN_TOKEN_STALE");
    renameSync(temporary, filename);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function main() {
  const selected = parseArguments(process.argv.slice(2));
  const root = canonicalRoot(selected["project-root"]);
  const server = verifiedServer(root);
  const configPath = path.join(root, ".mcp.json");
  const ignorePath = path.join(root, ".gitignore");
  const configSource = readRegular(configPath, "CLAUDE_CONFIG_UNSAFE");
  const ignoreSource = readRegular(ignorePath, "GITIGNORE_UNSAFE");
  const { state, document } = claudeConfig(configSource, server);
  if (state === "reusable") {
    emit({ status: "VERIFIED", code: "ALREADY_CONFIGURED", config: ".mcp.json", mutation: "NONE" });
    return;
  }

  const gitTracked = isTracked(root);
  // Ignoring a tracked file has no effect, so leave .gitignore alone then.
  const addIgnore = !gitTracked && !(ignoreSource ?? "").split(/\r?\n/).includes(".mcp.json");
  const plan = {
    canonicalProjectRoot: root,
    serverKey: SERVER_ID,
    server,
    files: [
      { path: ".mcp.json", action: state === "absent" ? "CREATE" : "ADD_SERVER_KEEP_OTHERS", currentSha256: configSource === null ? null : sha256(configSource) },
      ...(addIgnore ? [{ path: ".gitignore", action: "APPEND_MCP_JSON", currentSha256: ignoreSource === null ? null : sha256(ignoreSource) }] : []),
    ],
    gitTracked,
  };
  const confirmation = `CONFIGURE_CLAUDE_MCP:${sha256(JSON.stringify(plan))}`;
  if (selected.confirmation === undefined) {
    emit({ status: "NOT_RUN", code: "PLAN_READY", plan, confirmation, mutation: "NONE" });
    return;
  }
  if (selected.confirmation !== confirmation) throw new Blocked("PLAN_TOKEN_STALE");

  // .gitignore goes first so machine paths are never briefly committable.
  if (addIgnore) {
    const separator = !ignoreSource || ignoreSource.endsWith("\n") ? "" : "\n";
    const mode = ignoreSource === null ? 0o644 : lstatSync(ignorePath).mode & 0o777;
    replaceFile(ignorePath, ignoreSource, `${ignoreSource ?? ""}${separator}.mcp.json\n`, "GITIGNORE_UNSAFE", mode);
  }
  const mode = configSource === null ? 0o600 : lstatSync(configPath).mode & 0o777;
  replaceFile(configPath, configSource, `${JSON.stringify(document, null, 2)}\n`, "CLAUDE_CONFIG_UNSAFE", mode);
  if (claudeConfig(readRegular(configPath, "CLAUDE_CONFIG_UNSAFE"), server).state !== "reusable") throw new Blocked("CLAUDE_CONFIG_READBACK_FAILED");
  emit({ status: "VERIFIED", code: "CLAUDE_MCP_CONFIGURED", config: ".mcp.json", next: "new-thread" });
}

try {
  main();
} catch (error) {
  if (!(error instanceof Blocked)) throw error;
  emit({ status: "BLOCKED", code: error.message });
  process.exitCode = 1;
}
