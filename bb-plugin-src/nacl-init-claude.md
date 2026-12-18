
## Claude Code access in bb

Do this after the graph runner reports `NACL_SKILLS_ONLY_BOOTSTRAP` with
`bootstrap=VERIFIED`, or when a project already initialized for Codex must also
work in Claude Code threads. Run it unless the user wants Codex only.

1. Run the bundled
   [Claude MCP configurator](resources/bootstrap/configure-claude-mcp.mjs) with
   `--project-root <absolute root>`. Without a confirmation it changes nothing.
   It copies the verified `nacl_neo4j` entry from `.codex/config.toml` and never
   reads or prints the graph password.
2. On `PLAN_READY`, show the plan and its exact
   `CONFIGURE_CLAUDE_MCP:<sha256>` confirmation, then stop. If `gitTracked` is
   `true`, warn that machine-specific paths would enter a tracked file.
3. After the user repeats that exact confirmation, run the same command with
   `--confirmation <token>`. Report the returned `status` and `code` verbatim.
   `ALREADY_CONFIGURED` needs no confirmation.

Then ask the user to start a new bb thread. Claude Code may ask to approve the
project MCP server. Verify initialization separately in a thread for each
provider the user wants: one provider's MCP handshake proves nothing about the
other.
