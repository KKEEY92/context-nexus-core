import { Cloud, HardDrive, ShieldCheck, ChevronRight } from 'lucide-react'
import type { PrivacyGateSummary, AgentEnvironment } from '../governance/privacyGate.js'

export function ScopeInspector({
  summary: s,
  onMode,
  onAudit,
}: {
  summary: PrivacyGateSummary
  onMode: (mode: AgentEnvironment) => void
  onAudit: () => void
}) {
  const blocked = s.blockedNodes + s.blockedEdges
  return (
    <section className="panel gate">
      <div className="section-title">
        <ShieldCheck size={18} />
        Privacy gate<span className="eyebrow">SIMULATION</span>
      </div>
      <div className="segments agents" role="group" aria-label="Agent environment">
        <button aria-pressed={s.environment === 'local'} onClick={() => onMode('local')}>
          <HardDrive size={16} />
          Local agent
        </button>
        <button aria-pressed={s.environment === 'cloud'} onClick={() => onMode('cloud')}>
          <Cloud size={17} />
          Cloud agent
        </button>
      </div>
      <div className="stats" aria-live="polite">
        {(
          [
            ['Nodes', s.allowedNodes, s.totalNodes],
            ['Edges', s.allowedEdges, s.totalEdges],
          ] as const
        ).map(([name, n, total]) => (
          <div key={name}>
            <div className="stat-label">
              {name}
              <strong>
                {n} <small>/ {total}</small>
              </strong>
            </div>
            <div className="meter">
              <div style={{ width: (100 * n) / (total || 1) + '%' }} />
            </div>
          </div>
        ))}
      </div>
      <button className="audit-trigger" onClick={onAudit} aria-label="Open audit log">
        <span className={blocked ? 'blocked' : 'clear'}>
          <i />
          {blocked ? s.blockedNodes + ' nodes, ' + s.blockedEdges + ' edges blocked' : 'Full local access'}
        </span>
        <span>
          Audit log <ChevronRight size={14} />
        </span>
      </button>
    </section>
  )
}
