import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const bootstrap = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../plugins/nacl-bb/skills/nacl-init/resources/bootstrap");
const SECRET = "s".repeat(48);

// Uses the real Codex writer, so a change to its format fails here.
async function project(t, { bootstrapped = true } = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "nacl-bb-claude-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  if (!bootstrapped) return root;
  const launcher = path.join(root, "graph-infra", "scripts", "nacl-neo4j-mcp-launcher.mjs");
  const binary = path.join(root, "graph-infra", "bin", process.platform === "win32" ? "neo4j-mcp.exe" : "neo4j-mcp");
  await mkdir(path.dirname(launcher), { recursive: true });
  await mkdir(path.dirname(binary), { recursive: true });
  await writeFile(launcher, "");
  await writeFile(binary, "");
  await writeFile(path.join(root, "graph-infra", ".env"), `NEO4J_PASSWORD=${SECRET}\n`);
  const result = spawnSync(process.execPath, [path.join(bootstrap, "write-codex-mcp-config.mjs"), "--project-root", root,
    "--node", process.execPath, "--launcher", launcher, "--binary", binary, "--uri", "bolt://localhost:3587", "--database", "neo4j"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return root;
}

function configure(root, confirmation) {
  const args = [path.join(bootstrap, "configure-claude-mcp.mjs"), "--project-root", root, ...(confirmation ? ["--confirmation", confirmation] : [])];
  const result = spawnSync(process.execPath, args, { encoding: "utf8" });
  assert.ok(!result.stdout.includes(SECRET), "output must not contain the password");
  return { exit: result.status, ...JSON.parse(result.stdout) };
}

const readConfig = async (root) => JSON.parse(await readFile(path.join(root, ".mcp.json"), "utf8"));

test("plan changes nothing; apply writes the same server Codex uses; repeat is a no-op", async (t) => {
  const root = await project(t);
  const plan = configure(root);
  assert.equal(plan.code, "PLAN_READY");
  assert.ok(!existsSync(path.join(root, ".mcp.json")) && !existsSync(path.join(root, ".gitignore")));

  assert.equal(configure(root, plan.confirmation).code, "CLAUDE_MCP_CONFIGURED");
  const server = (await readConfig(root)).mcpServers.nacl_neo4j;
  const codex = await readFile(path.join(root, ".codex", "config.toml"), "utf8");
  assert.ok(codex.includes(`command = ${JSON.stringify(server.command)}`));
  assert.ok(codex.includes(`args = [${server.args.map((value) => JSON.stringify(value)).join(", ")}]`));
  assert.equal(server.env.NEO4J_URI, "bolt://localhost:3587");
  assert.ok(!JSON.stringify(server).includes(SECRET));
  assert.equal(await readFile(path.join(root, ".gitignore"), "utf8"), ".mcp.json\n");

  assert.equal(configure(root).code, "ALREADY_CONFIGURED");
});

test("other servers, settings, and ignore rules survive", async (t) => {
  const root = await project(t);
  await writeFile(path.join(root, ".mcp.json"), JSON.stringify({ note: 1, mcpServers: { other: { command: "x" } } }));
  await writeFile(path.join(root, ".gitignore"), "dist/");
  assert.equal(configure(root, configure(root).confirmation).exit, 0);
  const config = await readConfig(root);
  assert.equal(config.note, 1);
  assert.deepEqual(config.mcpServers.other, { command: "x" });
  assert.ok(config.mcpServers.nacl_neo4j);
  assert.equal(await readFile(path.join(root, ".gitignore"), "utf8"), "dist/\n.mcp.json\n");
});

test("a tracked .mcp.json is reported and .gitignore is left alone", async (t) => {
  const root = await project(t);
  await writeFile(path.join(root, ".mcp.json"), "{}");
  for (const args of [["init", "-q"], ["add", ".mcp.json"]]) assert.equal(spawnSync("git", ["-C", root, ...args]).status, 0);
  const plan = configure(root);
  assert.equal(plan.plan.gitTracked, true);
  assert.deepEqual(plan.plan.files.map((file) => file.path), [".mcp.json"]);
});

test("a stale confirmation is refused", async (t) => {
  const root = await project(t);
  const { confirmation } = configure(root);
  await writeFile(path.join(root, ".mcp.json"), "{}");
  assert.equal(configure(root, confirmation).code, "PLAN_TOKEN_STALE");
  assert.equal(await readFile(path.join(root, ".mcp.json"), "utf8"), "{}");
});

test("unsafe or conflicting states are blocked without changes", async (t) => {
  assert.equal(configure(await project(t, { bootstrapped: false })).code, "GRAPH_NOT_BOOTSTRAPPED");

  const malformed = await project(t);
  await writeFile(path.join(malformed, ".mcp.json"), "{");
  assert.equal(configure(malformed).code, "CLAUDE_CONFIG_MALFORMED");

  const conflict = await project(t);
  await writeFile(path.join(conflict, ".mcp.json"), JSON.stringify({ mcpServers: { nacl_neo4j: { command: "other" } } }));
  assert.equal(configure(conflict).code, "CLAUDE_MCP_CONFIG_CONFLICT");

  const edited = await project(t);
  const codexPath = path.join(edited, ".codex", "config.toml");
  await writeFile(codexPath, (await readFile(codexPath, "utf8")).replace('NEO4J_USERNAME = "neo4j"', 'NEO4J_USERNAME = "admin"'));
  assert.equal(configure(edited).code, "CODEX_MCP_CONFIG_CONFLICT");

  const partial = await project(t);
  await rm(path.join(partial, "graph-infra", "bin"), { recursive: true });
  assert.equal(configure(partial).code, "PARTIAL_GRAPH_STATE");
});

test("a symlinked .mcp.json is refused", { skip: process.platform === "win32" }, async (t) => {
  const root = await project(t);
  await writeFile(path.join(root, "elsewhere.json"), "{}");
  await symlink("elsewhere.json", path.join(root, ".mcp.json"));
  assert.equal(configure(root).code, "CLAUDE_CONFIG_UNSAFE");
});
