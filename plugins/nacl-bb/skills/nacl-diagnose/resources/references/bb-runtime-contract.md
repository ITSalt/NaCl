# NaCl runtime contract for bb

This skill runs in a bb thread on Claude Code or Codex. For the topics below,
this contract overrides the Skills-only runtime contract and the workflow text,
which were written for Codex Desktop. Every other gate, confirmation, and
evidence rule stays in force.

## Terms

- "Codex task" means a bb thread. "Open a new task" means: ask the user to
  start a new bb thread in the same project. Do not start it yourself.
- Run bundled `.sh` runners with `sh` and `.mjs` runners with `node`, using
  absolute paths inside this skill directory.

## Project MCP

Both providers use the server key `nacl_neo4j` and the same project graph.

| Provider | Project configuration | Tool names |
|---|---|---|
| Codex | `.codex/config.toml` | `read-cypher`, `write-cypher` on `nacl_neo4j` |
| Claude Code | `.mcp.json` | `mcp__nacl_neo4j__read-cypher`, `mcp__nacl_neo4j__write-cypher` |

Where the workflow text requires an entry in `.codex/config.toml`, require the
entry for the provider that runs this thread. If only the other provider is
configured, return `BLOCKED/PROJECT_MCP_NOT_CONFIGURED` and route to
`nacl-init`. Never use a Neo4j MCP server with another key as a substitute.

## Worktrees

The MCP configuration holds absolute paths and is ignored by Git, so a new
worktree does not contain it. In a worktree without it, do not bootstrap a
second graph. Return `BLOCKED/PROJECT_MCP_NOT_CONFIGURED` and tell the user to
copy `.codex/config.toml` and `.mcp.json` from the initialized checkout, or to
use a thread in that checkout.
