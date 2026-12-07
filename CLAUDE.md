<!-- Last updated: 2026-12-07 14:10 — Live Chat kit: pointer for Claude Code. -->

Read [AGENTS.md](AGENTS.md): it has the install steps and the rules for working on this kit.

When changing the kit itself:

- Edit files under `kit/`. Then run `node install.mjs examples/coffee-shop` and check that the demo still compiles:
  `cd examples/coffee-shop && npx tsc --noEmit`.
- Put a "Last updated: YYYY-MM-DD HH:MM" comment at the top of every file you edit.
- Nothing about any one business goes in `kit/`.
- Bump `kit/livechat/version.ts` when the widget changes.
