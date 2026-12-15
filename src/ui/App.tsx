import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  FileCheck2,
  GitBranch,
  Layers3,
  ScanSearch,
  Search,
  ShieldCheck,
  Sun,
  Waypoints,
} from 'lucide-react'
import type { GraphNode, GraphView, KnowledgeGraph } from '../schema/graph.schema.js'
import {
  CLOUD_AGENT_POLICY,
  LOCAL_AGENT_POLICY,
  evaluatePrivacyGate,
  projectForCloud,
  type AgentEnvironment,
} from '../governance/privacyGate.js'
import { NexusCanvas, type LayoutMode } from './NexusCanvas.js'
import { LayoutSwitcher } from './LayoutSwitcher.js'
import { ScopeInspector } from './ScopeInspector.js'
import { AuditDrawer, Modal } from './AuditDrawer.js'
import { Backdrop } from './Backdrop.js'
import { display, formatDate } from './presentation.js'

function Mark() {
  return (
    <svg className="brand-mark" viewBox="0 0 42 42" fill="none" aria-hidden="true">
      <g strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 29V13L20 4L36 13V29L21 38Z" stroke="#9582ff" />
        <path d="M5 29L21 20L36 29M5 13L21 20L36 13M21 20V4" stroke="#a795ff" />
      </g>
      {[
        [5, 13],
        [36, 13],
        [21, 38],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={3.5} fill="#b9acff" />
      ))}
      <circle cx="21" cy="20" r="5" stroke="#110f26" strokeWidth="2" fill="#52ebc9" />
    </svg>
  )
}
function exportJson(graph: GraphView, mode: AgentEnvironment) {
  const blob = new Blob([JSON.stringify(graph, null, 2) + '\n'], { type: 'application/json' })
  const link = document.createElement('a')
  link.download = 'helios-' + mode + '-view.json'
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function NodeInspector({
  node,
  graph,
  select,
}: {
  node: GraphNode
  graph: GraphView
  select: (id: string) => void
}) {
  const { Icon, description, color, label } = display(node)
  const relations = graph.edges.filter((e) => e.source === node.id || e.target === node.id)
  return (
    <section className="panel inspector" aria-label="Node inspector">
      <div className="section-title">
        <ScanSearch size={18} />
        Node inspector
      </div>
      <div className="inspect-body">
        <div className="identity">
          <div className="symbol" style={{ color }}>
            <Icon size={24} />
          </div>
          <div>
            <span className="node-kind" style={{ color }}>
              {node.type} · {label}
            </span>
            <h2 aria-live="polite">{node.label}</h2>
          </div>
        </div>
        <p className="summary">{description}</p>
        <dl>
          <div>
            <dt>Cluster</dt>
            <dd>{node.cluster}</dd>
          </div>
          <div>
            <dt>Timestamp</dt>
            <dd title={node.timestamp}>{formatDate(node.timestamp)}</dd>
          </div>
          <div>
            <dt>Confidence</dt>
            <dd>
              <span className="confidence">
                <b style={{ width: 100 * node.confidence + '%' }} />
              </span>
              {Math.round(node.confidence * 100)}%
            </dd>
          </div>
        </dl>
        <details>
          <summary>
            <FileCheck2 size={15} />
            Source &amp; ID <ChevronRight size={14} />
          </summary>
          <code>{node.id}</code>
          <code>{node.sourceRef}</code>
          <time dateTime={node.timestamp}>{node.timestamp}</time>
        </details>
        <div className="relations">
          <h3>
            <GitBranch size={15} />
            Connections <small>{relations.length}</small>
          </h3>
          {relations.map((e) => {
            const outgoing = e.source === node.id
            const peer = graph.nodes.find((n) => n.id === (outgoing ? e.target : e.source))!
            const peerLabel = display(peer)
            const Arrow = outgoing ? ArrowUpRight : ArrowDownLeft
            return (
              <button
                key={e.id}
                onClick={() => select(peer.id)}
                title={e.source + ' → ' + e.target + ' · ' + e.relation}
              >
                <Arrow
                  size={15}
                  style={{ color: peerLabel.color }}
                  aria-label={outgoing ? 'Outgoing' : 'Incoming'}
                />
                <span>{peerLabel.short}</span>
                <code className={e.verified ? '' : 'unverified'}>
                  {e.relation.replaceAll('_', ' ')}
                  {e.verified ? '' : ' *'}
                </code>
              </button>
            )
          })}
          {!relations.length && <p>No visible connections.</p>}
          {relations.some((e) => !e.verified) && (
            <small className="unverified">* Unverified relationship</small>
          )}
        </div>
      </div>
    </section>
  )
}

function NodeFinder({
  graph,
  select,
  close,
}: {
  graph: GraphView
  select: (id: string) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const found = graph.nodes.filter((n) =>
    [n.label, n.type, n.id, n.scope, n.cluster, display(n).short]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <Modal title="Find a node" onClose={close}>
      <input
        className="finder"
        aria-label="Node search"
        placeholder="Search by name, type, scope or cluster"
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && found[0]) select(found[0].id)
        }}
        autoFocus
      />
      <div className="results">
        {found.map((n) => {
          const { Icon, color, label } = display(n)
          return (
            <button key={n.id} onClick={() => select(n.id)}>
              <Icon size={18} style={{ color }} />
              {n.label}
              <small>{label}</small>
            </button>
          )
        })}
        {!found.length && <p>No visible nodes match your search.</p>}
      </div>
    </Modal>
  )
}

export function App({
  graph,
  digest,
  hashMode,
}: {
  graph: KnowledgeGraph
  digest: string
  hashMode: string
}) {
  const [mode, setMode] = useState<AgentEnvironment>('local')
  const [layout, setLayout] = useState<LayoutMode>('force')
  const [selected, setSelected] = useState<string | null>('node-grid-core')
  const [dialog, setDialog] = useState<'audit' | 'search' | null>(null)
  const result = useMemo(
    () => evaluatePrivacyGate(graph, mode === 'cloud' ? CLOUD_AGENT_POLICY : LOCAL_AGENT_POLICY),
    [graph, mode],
  )
  const view = result.filteredGraph
  const node = view.nodes.find((n) => n.id === selected)
  const close = () => setDialog(null)
  const audit = () => setDialog('audit')
  const select = (id: string) => {
    setSelected(id)
    close()
  }
  function switchMode(next: AgentEnvironment) {
    if (next === 'cloud' && selected && !projectForCloud(graph).nodes.some((n) => n.id === selected))
      setSelected(null)
    setMode(next)
    close()
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!dialog && (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key === 'k'))) {
        e.preventDefault()
        setDialog('search')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog])
  return (
    <div className="shell">
      <header>
        <div className="brand">
          <Mark />
          Context Nexus<span className="core">CORE</span>
        </div>
        <div className="actions">
          <button className="verified" onClick={audit} title="Inspect the demo digest">
            <ShieldCheck size={17} />
            <span>SHA-256 verified</span>
          </button>
          <button
            className="export"
            title={'Download ' + mode + ' graph as JSON'}
            onClick={() => exportJson(mode === 'cloud' ? projectForCloud(graph) : view, mode)}
          >
            <Download size={16} />
            Export JSON
          </button>
        </div>
      </header>
      <main>
        <div className="workspace">
          <section className="map panel" aria-label="Graph explorer">
            <Backdrop />
            <div className="map-top">
              <div className="map-heading">
                <div className="eyebrow">
                  <Sun size={14} />
                  Synthetic dataset
                </div>
                <h1>Helios Urban Grid</h1>
              </div>
              <div className="map-controls">
                <LayoutSwitcher layout={layout} onChange={setLayout} />
                <button
                  className="find"
                  aria-label="Find a node"
                  title="Find a node (/)"
                  onClick={() => setDialog('search')}
                >
                  <Search size={18} />
                </button>
              </div>
            </div>
            <NexusCanvas
              graph={view}
              layout={layout}
              selectedNodeId={node?.id ?? null}
              onSelectNode={select}
            />
          </section>
          <aside>
            <ScopeInspector summary={result.summary} onMode={switchMode} onAudit={audit} />
            {node ? (
              <NodeInspector key={node.id} graph={view} node={node} select={select} />
            ) : (
              <section className="panel empty">
                <Waypoints size={35} />
                <h2>Select a visible node</h2>
                <p>
                  {mode === 'cloud'
                    ? 'The previous selection is hidden by the current policy.'
                    : 'Choose any node on the graph or use search.'}
                </p>
                <button onClick={() => setDialog('search')}>Browse nodes</button>
              </section>
            )}
          </aside>
        </div>
      </main>
      <footer>
        <span>
          <Check size={14} />
          Local only · No data sent
        </span>
        <span>
          <Layers3 size={14} />
          {view.nodes.length} nodes · {view.edges.length} edges
        </span>
        <span>
          KKEEY <b>/</b> context-nexus-core <b>v0.1.0</b>
        </span>
      </footer>
      {dialog === 'audit' && (
        <AuditDrawer result={result} digest={digest} hashMode={hashMode} onClose={close} />
      )}
      {dialog === 'search' && <NodeFinder graph={view} select={select} close={close} />}
    </div>
  )
}
