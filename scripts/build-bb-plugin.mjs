#!/usr/bin/env node

// Builds plugins/nacl-bb from the Codex Skills-only bundle plus bb-plugin-src/.
//   node scripts/build-bb-plugin.mjs          write the package
//   node scripts/build-bb-plugin.mjs --check  fail when the committed copy differs

import { execFileSync } from "node:child_process";
import { constants, copyFile, cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(repoRoot, "bb-plugin-src");
const outputRoot = path.join(repoRoot, "plugins", "nacl-bb");
// Left by `bb plugin build` and `npm install`; never part of the package.
const LOCAL_ONLY = new Set(["dist", "node_modules", "package-lock.json"]);
const CONTRACT_PATH = "resources/references/bb-runtime-contract.md";

async function listFiles(root, relative = "") {
  const files = [];
  for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
    if (relative === "" && LOCAL_ONLY.has(entry.name)) continue;
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(root, child));
    else if (entry.isFile()) files.push(child);
    else throw new Error(`Unsupported entry: ${path.join(root, child)}`);
  }
  return files.sort();
}

function addContractLink(source, skill) {
  const heading = /^# .+$/m.exec(source);
  if (!heading) throw new Error(`${skill}: SKILL.md has no title`);
  const end = heading.index + heading[0].length;
  return `${source.slice(0, end)}\n\nFirst read [the bb runtime contract](${CONTRACT_PATH}). It overrides\nhost-specific instructions below.${source.slice(end)}`;
}

async function build(destination, workspace) {
  const bundle = path.join(workspace, "skills-only");
  execFileSync(process.execPath, [path.join(repoRoot, "scripts", "build-codex-skills-only.mjs"), "--output", bundle], { stdio: ["ignore", "ignore", "inherit"] });
  await cp(path.join(sourceRoot, "package"), destination, { recursive: true });
  await cp(path.join(bundle, "LICENSE"), path.join(destination, "LICENSE"));
  await cp(path.join(bundle, "skills"), path.join(destination, "skills"), { recursive: true });
  const overlay = path.join(sourceRoot, "overlay");
  for (const file of await listFiles(overlay)) {
    // Exclusive: an overlay may add files but never shadow a shared one.
    await copyFile(path.join(overlay, file), path.join(destination, "skills", file), constants.COPYFILE_EXCL);
  }

  const skills = await readdir(path.join(destination, "skills"));
  for (const skill of skills) {
    const skillRoot = path.join(destination, "skills", skill);
    await cp(path.join(sourceRoot, "bb-runtime-contract.md"), path.join(skillRoot, CONTRACT_PATH));
    const entry = path.join(skillRoot, "SKILL.md");
    let text = addContractLink(await readFile(entry, "utf8"), skill);
    if (skill === "nacl-init") text = `${text.trimEnd()}\n${await readFile(path.join(sourceRoot, "nacl-init-claude.md"), "utf8")}`;
    await writeFile(entry, text);
  }
  return skills.length;
}

async function differences(expected, actual) {
  const expectedFiles = await listFiles(expected);
  const actualFiles = await listFiles(actual).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const result = actualFiles.filter((file) => !expectedFiles.includes(file)).map((file) => `unexpected: ${file}`);
  for (const file of expectedFiles) {
    if (!actualFiles.includes(file)) result.push(`missing: ${file}`);
    else if (!(await readFile(path.join(expected, file))).equals(await readFile(path.join(actual, file)))) result.push(`changed: ${file}`);
  }
  return result;
}

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--check")) throw new Error("Usage: build-bb-plugin.mjs [--check]");
const workspace = await mkdtemp(path.join(os.tmpdir(), "nacl-bb-"));
try {
  const staging = path.join(workspace, "package");
  const count = await build(staging, workspace);
  if (args[0] === "--check") {
    const stale = await differences(staging, outputRoot);
    if (stale.length > 0) {
      process.stderr.write(`${stale.join("\n")}\nplugins/nacl-bb is stale. Run: node scripts/build-bb-plugin.mjs\n`);
      process.exitCode = 1;
    } else process.stdout.write(`plugins/nacl-bb is up to date (${count} skills).\n`);
  } else {
    await rm(outputRoot, { recursive: true, force: true });
    await cp(staging, outputRoot, { recursive: true });
    process.stdout.write(`Built plugins/nacl-bb (${count} skills).\n`);
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}
