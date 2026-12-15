import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Fingerprint, X } from 'lucide-react'
import type { PrivacyGateResult } from '../governance/privacyGate.js'

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="dialog-content">
        <div className="dialog-head">
          <h2>{title}</h2>
          <button aria-label="Close dialog" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function AuditDrawer({
  result,
  digest,
  hashMode,
  onClose,
}: {
  result: PrivacyGateResult
  digest: string
  hashMode: string
  onClose: () => void
}) {
  const blocked = result.auditLog.filter((e) => e.action === 'BLOCK')
  const [onlyBlocked, setOnlyBlocked] = useState(blocked.length > 0)
  return (
    <Modal title="Local audit log" onClose={onClose}>
      <p className="muted">
        This view includes blocked identifiers for local inspection. The JSON export contains only the visible
        graph.
      </p>
      <section className="checksum">
        <strong>
          <Fingerprint size={16} /> SHA-256 verified
        </strong>{' '}
        <span>{hashMode}</span>
        <code>{digest}</code>
        <p>Checksum of the synthetic input file. No signature is claimed for this demo.</p>
      </section>
      <div className="audit-options">
        <code>{result.summary.policyId}</code>
        <label>
          <input type="checkbox" checked={onlyBlocked} onChange={(e) => setOnlyBlocked(e.target.checked)} />{' '}
          Blocked only ({blocked.length})
        </label>
      </div>
      <div className="log">
        {(onlyBlocked ? blocked : result.auditLog).map((e) => (
          <div key={e.targetType + e.targetId}>
            <code>{e.targetId}</code>
            <span className={e.action === 'ALLOW' ? 'good' : 'denied'}>{e.reason}</span>
          </div>
        ))}
        {onlyBlocked && !blocked.length && <p>No blocked elements.</p>}
      </div>
    </Modal>
  )
}
