import { useId, useMemo, useRef, useState, useLayoutEffect } from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import type { GraphView } from '../schema/graph.schema.js'
import { computeLayout, type LayoutMode } from '../engine/index.js'
import { timelineRange, type Point } from '../engine/geometry.js'
import { clusterCells } from '../engine/layoutCluster.js'
import { timeX } from '../engine/layoutTimeline.js'
import { display, scopeStyles } from './presentation.js'
export type { LayoutMode } from '../engine/index.js'

const WIDTH = 1000,
  HEIGHT = 600,
  CX = WIDTH / 2,
  CY = HEIGHT / 2
const canvasView = {
  force: { width: WIDTH, height: HEIGHT, padX: 92, padY: 77 },
  radial: { width: WIDTH, height: HEIGHT, padX: 45, padY: 50 },
  cluster: { width: WIDTH, height: HEIGHT, padX: 0, padY: 0 },
  timeline: { width: WIDTH, height: HEIGHT, padX: 94, padY: 97 },
}
export interface NexusCanvasProps {
  graph: GraphView
  layout: LayoutMode
  selectedNodeId: string | null
  onSelectNode: (id: string) => void
}

function Guides({ graph, layout }: Pick<NexusCanvasProps, 'graph' | 'layout'>) {
  if (layout === 'radial')
    return (
      <g className="guides">
        <ellipse cx={CX} cy={CY} rx="200.2" ry="110" />
        <ellipse cx={CX} cy={CY} rx="400.4" ry="220" />
      </g>
    )
  if (layout === 'cluster')
    return (
      <g className="guides">
        {clusterCells(graph, canvasView.cluster).map((c) => (
          <g key={c.name}>
            <rect x={c.x + 9} y={c.y + 8} width={c.w - 18} height={c.h - 16} rx="25" />
            <text x={c.x + 28} y={c.y + 36}>
              {c.name.replaceAll('-', ' ').toUpperCase()}
            </text>
          </g>
        ))}
      </g>
    )
  if (layout !== 'timeline' || !graph.nodes.length) return null
  const [min, max] = timelineRange(graph)
  const ticks = [min]
  const date = new Date(min)
  date.setUTCDate(1)
  date.setUTCHours(0, 0, 0, 0)
  while (date.setUTCMonth(date.getUTCMonth() + 1) <= max && ticks.length < 24) ticks.push(+date)
  return (
    <g className="guides">
      <line x1={94} y1="552" x2={906} y2="552" />
      {ticks.map((t) => {
        const x = timeX(t, min, max, canvasView.timeline)
        return (
          <g key={t}>
            <line x1={x} x2={x} y1="23" y2="555" />
            <text x={x} y="578" textAnchor="middle">
              {new Date(t).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase()}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function route(a: Point, b: Point, from: number, to: number) {
  const d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
  const ux = (b.x - a.x) / d,
    uy = (b.y - a.y) / d
  const bend = Math.min(d * 0.085, 35)
  return [
    'M',
    a.x + from * ux,
    a.y + from * uy,
    'Q',
    (a.x + b.x) / 2 - bend * uy,
    (a.y + b.y) / 2 + bend * ux,
    b.x - to * ux,
    b.y - to * uy,
  ].join(' ')
}

export function NexusCanvas({ graph, layout, selectedNodeId, onSelectNode }: NexusCanvasProps) {
  const ref = useRef<HTMLDivElement>(null)
  const root = useId().replaceAll(':', '')
  const [size, setSize] = useState({ w: 1000, h: 600 })
  const [zoom, setZoom] = useState<number | null>(null)
  const focus = layout === 'radial' ? selectedNodeId : null
  const points = useMemo(
    () => computeLayout(graph, layout, { viewport: canvasView[layout], focusNodeId: focus }),
    [graph, layout, focus],
  )
  const active = selectedNodeId ? points.get(selectedNodeId) : undefined
  const fit = Math.min(size.w / WIDTH, size.h / HEIGHT)
  const scale = fit * (zoom ?? Math.max(1, 0.78 / fit))
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const resize = () => setSize({ w: canvas.clientWidth || WIDTH, h: canvas.clientHeight || HEIGHT })
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    canvas.scrollLeft = (active?.x ?? CX) * scale - size.w / 2
    canvas.scrollTop = (active?.y ?? CY) * scale - size.h / 2
  }, [active, scale, size])

  const scroll = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  if (!graph.nodes.length) return <p>No elements visible for this policy.</p>
  const ratio = scale / fit
  return (
    <>
      <div
        className="viewport"
        ref={ref}
        aria-label="Graph viewport"
        tabIndex={0}
        onPointerDown={(event) => {
          if (event.pointerType !== 'mouse' || (event.target as Element).closest('[role=button]')) return
          const pane = event.currentTarget
          pane.setPointerCapture(event.pointerId)
          scroll.current = { x: event.clientX, y: event.clientY, left: pane.scrollLeft, top: pane.scrollTop }
        }}
        onPointerMove={(event) => {
          const start = scroll.current
          if (!start) return
          event.currentTarget.scrollTo(
            start.left + start.x - event.clientX,
            start.top + start.y - event.clientY,
          )
        }}
        onLostPointerCapture={() => {
          scroll.current = null
        }}
      >
        <svg
          className="network"
          role="group"
          aria-label={'Helios graph, ' + layout + ' layout'}
          style={{
            left: Math.max(0, (size.w - WIDTH * scale) / 2),
            top: Math.max(0, (size.h - HEIGHT * scale) / 2),
          }}
          width={WIDTH * scale}
          height={HEIGHT * scale}
          viewBox="0 0 1000 600"
        >
          <defs>
            {['#8184a6', '#b19cff', '#ffb369'].map((fill, i) => (
              <marker
                key={fill}
                id={root + 'arrow' + i}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="8"
                markerHeight="8"
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M0 0L10 5L0 10 2 5Z" fill={fill} />
              </marker>
            ))}
          </defs>
          <Guides graph={graph} layout={layout} />
          {graph.edges.map((edge) => {
            const a = points.get(edge.source)!,
              b = points.get(edge.target)!
            const hot = edge.source === selectedNodeId || edge.target === selectedNodeId
            const index = !edge.verified ? 2 : hot ? 1 : 0
            const d = route(
              a,
              b,
              edge.source === selectedNodeId ? 35 : 23,
              edge.target === selectedNodeId ? 40 : 28,
            )
            return (
              <g key={edge.id} data-edge={edge.id} className={'link type' + index}>
                <path
                  d={d}
                  markerEnd={'url(#' + root + 'arrow' + index + ')'}
                  strokeDasharray={edge.verified ? undefined : '6 6'}
                />
                <path d={d} className="hit">
                  <title>
                    {edge.source +
                      ' → ' +
                      edge.target +
                      ' · ' +
                      edge.relation +
                      (edge.verified ? '' : ' (unverified)')}
                  </title>
                </path>
              </g>
            )
          })}
          {graph.nodes.map((node) => {
            const p = points.get(node.id)!
            const chosen = node.id === selectedNodeId
            const { Icon, short, color, label } = display(node)
            const lane = [...points.values()].filter((q) => q.y === p.y).sort((a, b) => a.x - b.x)
            const above = layout === 'timeline' && lane.indexOf(p) % 2 === 1
            const titleY = (chosen ? 58 : 45) * (above ? -1 : 1)
            return (
              <g
                key={node.id}
                data-node={node.id}
                transform={'translate(' + p.x + ' ' + p.y + ')'}
                role="button"
                aria-label={node.label + ', ' + label}
                aria-pressed={chosen}
                tabIndex={0}
                style={{ color }}
                className="vertex"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectNode(node.id)
                  }
                }}
                onClick={() => onSelectNode(node.id)}
              >
                <title>{node.label + ' · ' + node.scope}</title>
                <circle className="touch" r="32" />
                <circle className="field" r={chosen ? 36 : 28} />
                {chosen && <circle className="orbit" r="37" />}
                <circle className="orb" r={chosen ? 28 : 21} />
                <circle fill="currentColor" fillOpacity={chosen ? 0.24 : 0.11} r={chosen ? 28 : 21} />
                <Icon
                  x={chosen ? -14 : -10}
                  y={chosen ? -14 : -10}
                  size={chosen ? 28 : 20}
                  strokeWidth={1.75}
                />
                <text textAnchor="middle" y={titleY}>
                  {short}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="map-footer">
        <div className="legend" aria-label="Visible scopes">
          {graph.scopes.map((scope) => (
            <span key={scope.id}>
              <i style={{ background: scopeStyles[scope.id]?.color }} />
              {scopeStyles[scope.id]?.label ?? scope.label}
            </span>
          ))}
          {graph.edges.some((e) => !e.verified) && (
            <span>
              <b />
              Unverified
            </span>
          )}
        </div>
        <div className="zoom">
          <button
            aria-label="Zoom out"
            disabled={ratio <= 1}
            onClick={() => setZoom(Math.max(1, ratio - 0.35))}
          >
            <Minus size={16} />
          </button>
          <button className="reset" title="Reset zoom" onClick={() => setZoom(null)}>
            {Math.round(ratio * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            disabled={ratio >= 4}
            onClick={() => setZoom(Math.min(4, ratio + 0.35))}
          >
            <Plus size={16} />
          </button>
          <button aria-label="Fit entire graph" title="Fit entire graph" onClick={() => setZoom(1)}>
            <Scan size={17} />
          </button>
        </div>
      </div>
    </>
  )
}
