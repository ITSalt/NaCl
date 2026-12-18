[Home](../../README.md) > [Quick Start](../quickstart.md) > bb plugin

🇷🇺 [Русская версия](install-bb-plugin.ru.md)

# Install the NaCl plugin in bb

[bb](https://getbb.app) runs Claude Code and Codex threads. This experimental plugin adds the ten public NaCl skills to both.

## Requirements

- bb 0.52 or newer.
- On the machine that runs the threads: Docker, Git, and Node.js 20 or newer.

## Install

```sh
bb plugin install git:https://github.com/ITSalt/NaCl.git@main --plugin nacl
```

If you also use the NaCl plugin or symlinked skills for Claude Code, disable them for bb projects. Otherwise Claude threads see two sets of NaCl skills.

## Initialize a project

1. Open a thread in the project and run `nacl-init`.
2. Review the plan and confirm it. The bundled runner creates the project graph and writes the `nacl_neo4j` MCP server to `.codex/config.toml`.
3. For Claude Code, confirm the second plan. It copies the same server to `.mcp.json` and adds that file to `.gitignore`.
4. Start a new thread and run `nacl-init` again to verify the connection. Do this once for each provider you use.

The graph password stays in `graph-infra/.env`. Neither MCP file contains it.

A project that is already initialized for Codex needs only steps 3 and 4.

## Limits

- Only Claude Code and Codex threads get the skills.
- Both MCP files contain absolute paths and are ignored by Git, so a new worktree does not have them. Copy `.codex/config.toml` and `.mcp.json` from the initialized checkout, or work in that checkout.
- The plugin supports a graph on the same machine. It does not configure a remote graph.

## Maintain the package

`plugins/nacl-bb` is generated and committed, because bb does not run package scripts when it installs from Git. Edit `bb-plugin-src/` or the Codex package sources, then run:

```sh
node scripts/build-codex-plugin.mjs
node scripts/build-bb-plugin.mjs
node --test tests/bb-plugin/*.test.mjs
```

Release tags for this package use the directory prefix, for example `nacl-bb/v0.1.0`.
