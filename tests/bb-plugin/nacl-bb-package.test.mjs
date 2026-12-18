import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const packageRoot = path.join(repoRoot, "plugins", "nacl-bb");
const skillsRoot = path.join(packageRoot, "skills");
const skills = (await readdir(skillsRoot)).sort();

test("committed package matches its sources", () => {
  const result = spawnSync(process.execPath, [path.join(repoRoot, "scripts", "build-bb-plugin.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

test("collection manifest points at the package", async () => {
  const collection = JSON.parse(await readFile(path.join(repoRoot, ".bb", "plugins.json"), "utf8"));
  assert.deepEqual(collection.plugins, [{ name: "nacl", source: "./plugins/nacl-bb" }]);
  const manifest = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"));
  assert.equal(manifest.name, "bb-plugin-nacl");
});

test("server entry selects exactly the packaged skills", async () => {
  const server = await readFile(path.join(packageRoot, "server.ts"), "utf8");
  assert.deepEqual([...server.matchAll(/"(nacl-[a-z]+)"/g)].map((match) => match[1]).sort(), skills);
});

test("server configure returns tools array and scopes skills by provider", async () => {
  const source = await readFile(path.join(packageRoot, "server.ts"), "utf8");
  const js = source
    .replace(/^import type .*;\r?\n/m, "")
    .replace(/:\s*BbPluginApi\b/, "");
  const mod = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
  let configure;
  mod.default({
    agents: {
      configure(fn) {
        configure = fn;
      },
    },
  });
  assert.equal(typeof configure, "function");

  for (const id of ["claude-code", "codex"]) {
    const result = configure({ provider: { id } });
    assert.deepEqual(Object.keys(result).sort(), ["skills", "tools"]);
    assert.deepEqual(result.tools, []);
    assert.deepEqual([...result.skills].sort(), skills);
  }
  for (const id of ["pi", "acp-antigravity"]) {
    const result = configure({ provider: { id } });
    assert.deepEqual(Object.keys(result).sort(), ["skills", "tools"]);
    assert.deepEqual(result.tools, []);
    assert.deepEqual(result.skills, []);
  }
});

for (const skill of skills) {
  test(`${skill} is self-contained and starts with the bb contract`, async () => {
    const root = path.join(skillsRoot, skill);
    const entry = await readFile(path.join(root, "SKILL.md"), "utf8");
    assert.match(entry, new RegExp(`^---\\nname: ${skill}\\n`));
    const links = [...entry.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]).filter((link) => !/^[a-z]+:/i.test(link));
    assert.equal(links[0], "resources/references/bb-runtime-contract.md");
    for (const link of links) {
      const target = path.resolve(root, link);
      assert.ok(target.startsWith(`${root}${path.sep}`), `${link} leaves the skill`);
      assert.ok((await lstat(target)).isFile(), `${link} is not a file`);
    }
  });
}
