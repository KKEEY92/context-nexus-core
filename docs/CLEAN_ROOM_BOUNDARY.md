# Clean-room boundary

Develop this project from public specifications, independently written code, public dependencies and synthetic examples. Keep a separate Git history. Do not copy private commits, patches, documentation, test exports or configuration into this repository.

| Area | Public core | Keep outside the repository |
| --- | --- | --- |
| Data | Graph, scope and demo manifest schemas, fictional Helios graph | User documents, private taxonomies, vaults, real event logs |
| Policy | Local and cloud simulations, structured decisions | Personal term lists, organization-specific permissions, audit records from actual users |
| Graph | Force, radial, cluster and timeline engines | Host indexes, private embeddings and retrieval services |
| Bridge | In-memory verification using a pinned public dependency and ephemeral test keys | Production packages, keys, credentials, sync jobs, live transport |
| Workbench | Local React and SVG app, reviewed synthetic screenshot | Desktop shells, native signing, tracking, external APIs |

## Review procedure

- Review new text, dependency pins, screenshots, file names and Git identities before committing. Use a public handle and a privacy-preserving commit address.
- Keep the Helios artifact and manifest synthetic. Check each node reference and the actual prose. Keep private screening dictionaries in a local, untracked hook if needed.
- Run `npm run test:clean-room` after staging. It scans text and file names in the working tree and reads Git index blobs when available. It excludes generated directories at the root of the working tree. A tracked generated artifact still fails the index scan.
- The guard flags common credential formats, personal email addresses, home directories, internal network names, unexpected demo files, links and unreviewed binaries. The screenshot is accepted by an exact SHA-256 pin. A changed image requires a new visual and metadata review.
- Run `npm run ci`. It checks the raw demo digest and the two policy outcomes independently of the file scan. Inspect the staged diff and Git history as a separate step.

The scanner is heuristic. It cannot determine whether a paragraph or an image contains personal information. A synthetic flag is a declaration by the contributor. CI starts after submission, so run the guard locally before sharing anything.
