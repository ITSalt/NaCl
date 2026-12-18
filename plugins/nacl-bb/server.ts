import type { BbPluginApi } from "@get-bb/plugin-sdk";

// The project graph is reached through a project-local stdio MCP server, which
// only these providers load. Other providers would see skills that cannot run.
const SUPPORTED_PROVIDERS = new Set(["claude-code", "codex"]);

const SKILLS = [
  "nacl-ba",
  "nacl-diagnose",
  "nacl-fix",
  "nacl-goal",
  "nacl-init",
  "nacl-migrate",
  "nacl-publish",
  "nacl-sa",
  "nacl-tl",
  "nacl-verify",
];

export default function plugin(bb: BbPluginApi) {
  bb.agents.configure((context) => ({
    tools: [],
    skills: SUPPORTED_PROVIDERS.has(context.provider.id) ? SKILLS : [],
  }));
}
