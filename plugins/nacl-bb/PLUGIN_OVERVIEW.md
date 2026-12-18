NaCl takes a feature from business analysis to release and keeps the requirements, entities, use cases and delivery evidence in a Neo4j graph that belongs to your project.

## What you get

Ten skills for Claude Code and Codex threads: `nacl-init`, `nacl-ba`, `nacl-sa`, `nacl-tl`, `nacl-fix`, `nacl-diagnose`, `nacl-verify`, `nacl-goal`, `nacl-migrate` and `nacl-publish`. Both providers work with the same graph, so you can specify in one thread and implement in another.

## Before you start

You need Docker and Node.js 20 or newer on the machine that runs the thread. Start with `nacl-init`: it shows every file, port and Docker resource it will create and waits for your confirmation.

## Limits

Other providers do not get the skills, because they cannot load the project MCP server. Worktree threads need the local MCP configuration copied into the worktree.
