# Architecture

The browser and Node paths converge on a validated synthetic knowledge graph. A host should apply its policy before exposing any graph data to another process.

## Browser workbench

1. `src/ui/main.tsx` loads the local artifact bytes or decodes the embedded copy. `src/engine/integrity.ts` checks the manifest, digest and expected agent outcomes before React mounts the graph. A failure shows an error code and disables exploration.
2. `src/governance/privacyGate.ts` validates input and policy, evaluates scopes, drops nodes, removes edges with missing endpoints and applies the verification rule. It validates the resulting view separately. The full result contains local audit data.
3. The SVG canvas, inspector and search receive the current view. An agent switch clears a hidden selection. The local audit can show the reasons for any missing nodes or edges.
4. The cloud download uses `projectForCloud`. The browser builds a JSON file in memory when the user requests it. No model or cloud service runs.

The engine in `src/engine` uses ordered IDs and deterministic tie breaking. Force uses a bounded spring simulation with a fixed set of starting positions for small graphs. Radial uses a selected node or the highest degree node, with an ID tie break. Cluster uses a domain grid. Timeline uses elapsed time in UTC. Reordering the same input preserves coordinates within a given runtime. Different math implementations may round floating point values differently.

## Node adapter

[Bridge v0.1.0](https://github.com/KKEEY92/context-bridge-core/tree/e22bfb3b2835daaf64889fa95fbad32fbc2adb08) is pinned by commit in `package.json` and by archive integrity in `package-lock.json`. `npm run bridge` compiles the original sources and synthetic test helpers into `dist/upstream`. The browser entry excludes these Node modules.

```ts
import { readSignedBridgeSnapshot, type BridgeFiles } from 'context-nexus-core/bridge'
import { projectForCloud } from 'context-nexus-core'

export function inspect(chain: readonly BridgeFiles[], trustedPolicy: unknown) {
  const result = readSignedBridgeSnapshot(chain, {
    policy: trustedPolicy,
    consumerId: 'assistant-b',
    documentId: 'meridian-cli.project-status',
    synthetic: true,
  })
  return { localCheckpoint: result.checkpoint, view: projectForCloud(result.graph) }
}
```

Supply an ordered sequence starting at zero. Each element holds the original `release`, `manifest` and `snapshot` as byte arrays. Preserve all bytes including the final newline. The trusted policy comes from the caller independently of those files.

- Upstream `verifyRelease` validates the canonical envelope and verifies Ed25519 over the canonical release payload (schema 1). The policy binds issuer, public key fingerprint, key status, destination, human grant and genesis release. Nexus checks the consumer, document, release chain and scopes.
- Each entry binds `manifest.json` (schema 4) and `CANONICAL_CONTEXT_SNAPSHOT.md` by their individual SHA-256 hashes. Upstream `verifyPackage` checks their byte contracts and source declarations. The adapter compares issuer, scope, document and version.
- A new manifest must advance version and observation time, bind the preceding manifest and pass the upstream statement conflict check. A renewed release may reuse the same manifest. The head expires at the earliest applicable release, manifest or statement deadline. The upstream access check covers both snapshot and statements.
- The result is a frozen graph, checkpoint and local provenance. For updates, supply the last trusted `checkpoint` with the complete chain. It must match at its sequence and the new head must be strictly newer. Persist checkpoints separately per policy, consumer and document. Recheck validity before reusing a result.

## Supported profile

This is a read-only adapter for one synthetic document present and authorized throughout a contiguous release chain. It accepts `synthetic.*` document IDs and the upstream `meridian-cli.project-status` example with an explicit synthetic assertion. It accepts up to 64 releases and 1 MiB per file. The projection must fit the [graph limits](./DATA_MODEL.md). A chain with missing steps, an external predecessor or an unsupported projection fails closed.

The adapter cannot discover withheld releases. The caller supplies the complete chain and a trusted clock. Live transport permission checks, catalog discovery, usage receipts and durable checkpoint storage belong to the host. For those features use the original Bridge reader.

## Reproducing the comparison

`npm run ci` exercises the upstream synthetic fixture with runtime-generated keys in a temporary directory. The tests compare the genesis and successor checkpoints against `BridgeReader`. After the build, `npm run verify:bridge` runs the original Meridian CLI handoff and checks sequence, version and all three hashes at document versions `0.1.0`, `0.2.0` and `0.3.0`. These are document revisions within Bridge **v0.1.0**. The temporary transport and receipts are deleted on exit.
