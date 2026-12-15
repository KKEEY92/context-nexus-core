# Security policy

## Reporting

Security fixes target the `0.1.x` line. Keep suspected vulnerabilities and sensitive evidence out of public issues, discussions and pull requests.

Use [GitHub private vulnerability reporting](https://github.com/KKEEY92/context-nexus-core/security/advisories/new) when enabled. If the private form is unavailable, request a confidential channel from the [maintainer](https://github.com/KKEEY92) without posting reproduction details. Include the affected commit or version, component, expected behavior, observed error and a minimal synthetic test. Never include a real snapshot, key or access token.

The response goals are acknowledgment within 72 hours, initial triage within seven days and coordinated remediation of confirmed high-severity issues within 30 days where feasible. These are targets. Discuss disclosure timing and credit privately.

## Trust boundaries

- **Input integrity.** The CLI and browser compare graph bytes with a trusted demo manifest, then validate schema, metadata and outcomes. The CLI limits paths to regular demo files. A party able to replace both files or the running code can also replace the reference digest.
- **Agent visibility.** Only `public` and `architecture` with an affirmative scope flag can reach a cloud view. Disallowed scopes, blocked nodes, incident edges and unverified edges are removed. A denied graph can be empty. Source references are redacted. Applications should pass only `projectForCloud(graph)` to an external consumer. The local audit, counts, graph, checkpoints, and diagnostic errors can reveal information about removed data.
- **Data classification.** Allowed text, IDs, timestamps, relationships and evidence digests can still identify information. The gate relies on correct labels and reviewed synthetic content. The demo runs in one browser process and intentionally includes the full synthetic input. Its controls simulate agent permissions. They do not authenticate the browser user.
- **Signed input.** The Node adapter verifies the detached release, grant, trust anchor, hash chain, exact package bytes, source bindings, validity windows and content policy. Only verified synthetic inputs within the [supported profile](./docs/ARCHITECTURE.md) may be projected. Supply trusted policy, time, checkpoint and full release history independently. Without a trusted checkpoint a valid, unexpired historical prefix can be replayed. Never reuse an expired result.
- **Operational scope.** The adapter does not store keys, discover releases, check transport permissions or persist state. The host is responsible for those controls and for process isolation. A signature authenticates approved bytes. It cannot establish the truth of a claim or the contents of an absent source file.

Review the [clean-room rules](./docs/CLEAN_ROOM_BOUNDARY.md) before sharing reproductions.
