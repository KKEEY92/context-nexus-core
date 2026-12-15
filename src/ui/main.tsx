import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/space-grotesk'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './workbench.css'
import url from '../../demo/synthetic-graph.v1.json?url&no-inline'
import manifest from '../../demo/synthetic-manifest.json' with { type: 'json' }
import { DemoIntegrityError, verifyDemoBytes } from '../engine/integrity.js'
import { App } from './App.js'

const root = createRoot(document.getElementById('root')!)
async function load() {
  const packed = document.getElementById('offline-graph')?.textContent
  let bytes: Uint8Array
  if (packed) bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))
  else {
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error' })
    if (!response.ok) throw new Error('Artifact unavailable')
    bytes = new Uint8Array(await response.arrayBuffer())
  }
  const { graph, digest } = await verifyDemoBytes(bytes, manifest)
  root.render(
    <StrictMode>
      <App graph={graph} digest={digest} hashMode={manifest.artifact.hashMode} />
    </StrictMode>,
  )
}

load().catch((error: unknown) => {
  const code = error instanceof DemoIntegrityError ? error.code : 'BUNDLE_UNAVAILABLE'
  root.render(
    <main className="failure" role="alert">
      <strong>Graph unavailable</strong>
      <code>{code}</code>
      <p>
        Integrity verification failed. Check the original files with <code>npm run verify:demo</code>.
      </p>
    </main>,
  )
})
