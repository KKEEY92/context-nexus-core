# Graph data model

The [graph schema](../src/schema/graph.schema.ts) and [manifest schema](../src/schema/manifest.schema.ts) are strict. Unknown fields, unsupported versions and invalid references fail validation.

## Helios graph v1

| Field | Contract |
| --- | --- |
| `schemaVersion`, `datasetId` | Version `1.0.0` and a stable dataset ID |
| `synthetic`, `generatedAt`, `description` | Literal true, ISO timestamp with time zone, and up to 500 characters |
| `scopes` | One to 32 unique scope definitions with an ID, label and `cloudAllowed` |
| `nodes` | Up to 256 unique IDs with type, label, scope, cluster, timestamp, confidence, source reference and summary |
| `edges` | Up to 2,048 unique IDs with source, target, relation, verification flag and timestamp |

IDs are unique within each collection. Node and edge IDs begin with a lowercase ASCII letter or digit and use at most 120 characters. Periods, underscores and hyphens are permitted after the first character. Each node references a declared scope. Each directed edge must join two different, existing nodes. Edges cannot predate either endpoint. Events cannot follow graph generation.

Node types are `concept`, `system`, `decision` and `incident`. Summaries contain up to 600 characters. Confidence is a number from 0 to 1. Input references use `synthetic://` and are opaque labels. The application never fetches a reference.

Relations are `depends_on`, `governs`, `affects`, `mitigates`, `blocks_cloud_export`, `verified_by`, `supersedes` and `published_as`. A relation describes data. Only the policy controls visibility.

## Views, evidence and audit

`KnowledgeGraphSchema` validates input. `GraphViewSchema` also permits no remaining scopes and the redaction marker `redacted://policy`. Cloud views replace the dataset ID, description and scope labels with neutral identifiers. Allowed labels and summaries remain visible. Review free text independently of structural checks.

The original Helios fixture retains its German summaries. The workbench uses short labels and English descriptions for the demo. Exported values come from the validated graph. The fixture has five public nodes, four architecture nodes, two operations nodes and one restricted node. Each of its four domain clusters contains three nodes.

The Bridge projection creates one concept per statement and one per referenced source. Source node IDs derive from the source reference hash. The synthetic source reference contains the declared content digest. An edge points from each statement to its source. Only `VERIFIED` evidence sets the edge flag and statement confidence to one. Other statement confidence values are zero. Source nodes represent a declared binding and receive one. These values encode evidence status and do not estimate truth. Source documents are never loaded.

The local audit records target kind, ID, action and reason. A blocked endpoint takes precedence over an unverified edge. A fully denied graph has empty scopes, nodes and edges. The local audit and summary remain outside the exported view.

## Manifest

The demo manifest pins the path, schema, dataset, generation instant, SHA-256 digest, counts and expected gate totals. The repository requires `raw-file-bytes` with LF line endings. A one-byte change to the graph fails the digest check before JSON parsing. The library also exposes a separate canonical JSON comparison for graph tests. Bridge packages always use the original upstream protocol serializers.
