# context-nexus-core

**See which facts and relationships an agent can use before you share a graph.**

Explore a fictional municipal microgrid in four layouts. Select the maintenance keyring and switch from **Local agent** to **Cloud agent**. The keyring disappears from the graph, search, inspector and JSON export. Open **Audit log** to see why it was blocked. Both agents run as simulations on your device.

![The Helios Urban Grid workbench with the microgrid controller selected and the full local graph visible](./docs/workbench.jpg)

## Quickstart

Use Node.js 22.12+ on the 22 line, Node.js 24 or Node.js 26+ with npm. Run these commands in the repository root.

```sh
npm ci
npm run ci
npm run dev
```

Open [the workbench](http://127.0.0.1:5173). Press `/` to find a node. Use Tab and Enter to inspect it, follow a connection in the inspector, or choose **Radial** to center the selection. Drag the graph to pan. **Fit entire graph** restores the overview.

Installation downloads locked packages, including the pinned public Bridge source archive. After the build you can also open `dist/Helios-Urban-Grid.html` directly in a modern browser with Web Crypto. It includes the data, fonts, code and license notices and works offline.

## What changes at the privacy gate?

[Helios Urban Grid](./demo/synthetic-graph.v1.json) has four clusters, four scopes and eight kinds of directed relationship. Its events span July through December 2026.

| Agent | Visible scopes | Nodes | Edges | Source references |
| --- | --- | ---: | ---: | --- |
| Local | All four | 12 | 14 | Synthetic references |
| Cloud | `public`, `architecture` | 9 | 8 | Redacted |

The cloud policy excludes two operations nodes and one restricted node. Five edges lose an endpoint. One more edge, `edge-13`, lacks verification. **Export JSON** saves only the current projection. The local audit retains blocked IDs and stays separate. Anyone with the demo files can inspect the complete synthetic input.

## Using the core

After building, the ESM entry point works in Node without React or a browser.

```js
import { readFile } from 'node:fs/promises'
import { verifyDemoBytes, projectForCloud, computeLayout } from 'context-nexus-core'

const bytes = await readFile('demo/synthetic-graph.v1.json')
const metadata = JSON.parse(await readFile('demo/synthetic-manifest.json', 'utf8'))
const { graph } = await verifyDemoBytes(bytes, metadata)
const view = projectForCloud(graph)
const positions = computeLayout(view, 'timeline')
console.log(positions.size, view.edges.length) // 9 8
```

**Force** follows relationships. **Radial** separates direct neighbors from the rest of the graph. **Cluster** groups nodes by domain. **Timeline** places each event on a time axis with one lane per cluster. Layouts use stable ordering and no random seed.

## Signed Bridge input

The browser demo checks its input against a [SHA-256 manifest](./demo/synthetic-manifest.json). This checksum detects changed graph bytes. The demo has no digital signature.

The separate Node entry point `context-nexus-core/bridge` reads synthetic [context-bridge-core v0.1.0](https://github.com/KKEEY92/context-bridge-core/tree/v0.1.0) packages. It verifies the Ed25519 signature on a detached release. The signed entry binds the exact manifest and snapshot through their SHA-256 digests. The caller supplies a trusted policy and original bytes. The adapter has no transport or signing step.

The [compatibility check](./scripts/check-bridge.mjs) runs the original two-assistant handoff and compares the compiled adapter's checkpoints with those written by the original reader at all three document versions. See the [architecture and supported input profile](./docs/ARCHITECTURE.md).

## Verification

| Command | What it checks |
| --- | --- |
| `npm run ci` | Clean-room guard, typecheck, demo verification, tests, production build and Bridge handoff |
| `npm run test:clean-room` | Working tree and Git index when available, including the reviewed screenshot |
| `npm run typecheck` | Strict TypeScript checks and compilation of the pinned Bridge sources |
| `npm run verify:demo` | Raw bytes, metadata, counts and both agent outcomes |
| `npm test` | Vitest suites including byte mutation, scope removal and signed release handling |
| `npm run build` | Typecheck, demo verification, Node ESM modules, browser app and offline HTML |
| `npm run verify:bridge` | Original handoff against the built package, run after a build |
| `npm run preview` | Serve the built browser app on loopback port 4173 |

## Documentation

- [Data model and provenance](./docs/DATA_MODEL.md)
- [Clean-room boundary](./docs/CLEAN_ROOM_BOUNDARY.md)
- [Security and private reporting](./SECURITY.md)
- [Contributing](./CONTRIBUTING.md) and [code of conduct](./CODE_OF_CONDUCT.md)

## License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
