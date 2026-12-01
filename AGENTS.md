# AGENTS.md

Instructions for coding agents working in this repository. Claude Code reads this file through `CLAUDE.md`; Codex, Cursor and other agents read it directly. Keep only what an agent would get wrong without being told: anything a linter, a formatter or the code itself already makes obvious does not belong here.

## Project

TODO: what this project is, who uses it, and what must never break (one short paragraph).

Stack: TODO: language, framework, database, hosting

## Commands

- TODO: how to install, run, test and build. Write only commands you have run.

## Layout

TODO: only folders whose purpose is not obvious from their name (where business logic lives, generated code not to edit by hand). Delete this section if the layout is standard for the stack.

## Rules not visible in the code

- Business rules and domain terms live in `CONTEXT.md`. Read it before changing behaviour it covers, and update it in the same change when a rule changes.
- Decisions that are hard to reverse live in `docs/adr/` (format and criteria in ADR 0001). Do not undo one without a new ADR that supersedes it.
- The server validates and authorizes every request. The front-end only displays data and never decides access, prices or limits.
- Secrets come from environment variables. `.env` is gitignored and is never read, printed, logged or committed; `.env.example` lists the keys without values.
- TODO: constraints only this project has (hosting limits, partner API contracts, legal requirements). Delete this line if there are none.

## Definition of done

- TODO: the commands that must pass before a change is done.
- A new or changed business rule is in `CONTEXT.md`; a new hard-to-reverse decision has an ADR.
- No secret, credential or personal data in code, logs, commits or docs.
