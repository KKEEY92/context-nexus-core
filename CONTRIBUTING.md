# Contributing

Start from `main` on a focused branch. Describe the user-visible change, assumptions and checks in your pull request. Read the [code of conduct](./CODE_OF_CONDUCT.md) and [clean-room boundary](./docs/CLEAN_ROOM_BOUNDARY.md) first. Use the [private reporting process](./SECURITY.md) for security issues.

## Before submitting

1. Install the locked dependencies with `npm ci`. Keep TypeScript strict, use ESM imports and keep browser code independent of Node-only modules.
2. Add a regression test for behavior changes. Generate test keys at runtime and keep temporary fixtures outside the working tree. Use synthetic data only. Keep the tests and workbench free of external runtime requests.
3. For UI changes, inspect both agents in all four layouts. Check keyboard navigation, narrow screens and both exported JSON files. Review any replacement screenshot and its metadata before updating its digest.
4. Stage only reviewed files. Inspect `git diff --cached` and `git diff --cached --check`. Run `npm run ci` before sharing. The same command runs in the GitHub workflow.
5. Explain any dependency or protocol change. Pin public sources, inspect the lockfile and exercise the upstream handoff. Keep the data and security documentation consistent with the code.

## Intentional demo revisions

Review the synthetic graph first. Preserve LF endings and compute `shasum -a 256 demo/synthetic-graph.v1.json` or `sha256sum demo/synthetic-graph.v1.json`. Update the digest, metadata and independently reviewed expected outcomes in the manifest. Review any English UI summaries and assertions affected by the change. Never automate a digest update as part of verification.
