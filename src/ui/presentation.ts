import {
  RadioTower,
  Radio,
  Cpu,
  BatteryCharging,
  CloudOff,
  ChartSpline,
  Activity,
  Fingerprint,
  ShieldCheck,
  KeyRound,
  ClipboardCheck,
  ChartNoAxesCombined,
  Box,
  type LucideIcon,
} from 'lucide-react'
import type { GraphNode } from '../schema/graph.schema.js'

export const scopeStyles: Record<string, { label: string; color: string }> = {
  public: { label: 'Public', color: '#48dfbe' },
  architecture: { label: 'Architecture', color: '#aa96ff' },
  operations: { label: 'Operations', color: '#ffb369' },
  restricted_demo: { label: 'Restricted', color: '#ff7896' },
}

// Presentation strings for the public fixture. No translated copy enters the JSON export.
const labels: Record<string, [string, LucideIcon, string]> = {
  'node-grid-core': [
    'Microgrid Controller',
    Cpu,
    'Balances energy demand across neighborhood storage units in the Helios grid.',
  ],
  'node-legacy-telemetry': [
    'Legacy Polling',
    Radio,
    'An early 60-second polling design, superseded by event-driven telemetry.',
  ],
  'node-edge-sensor': [
    'Telemetry Node',
    RadioTower,
    'Samples substation voltage and temperature every ten seconds.',
  ],
  'node-inverter-sim': [
    'Inverter Simulator',
    BatteryCharging,
    'Simulates battery charging cycles and frequency stabilization with repeatable inputs.',
  ],
  'node-adr-offline': [
    'Local-First Failover',
    CloudOff,
    'Specifies at least 72 hours of autonomous control during a cloud outage.',
  ],
  'node-load-forecaster': [
    'Load Forecaster',
    ChartSpline,
    'Estimates short-term grid demand from local telemetry data.',
  ],
  'node-incident-drift': [
    'Clock Drift',
    Activity,
    'A simulated load test exposed inconsistent timestamps across the network.',
  ],
  'node-signed-snapshot': [
    'Signed Snapshot',
    Fingerprint,
    'Describes a versioned handoff of grid context with a SHA-256 checksum.',
  ],
  'node-privacy-policy': [
    'Privacy Gate',
    ShieldCheck,
    'Excludes unapproved scopes and unverified relationships before a cloud handoff.',
  ],
  'node-demo-secret': [
    'Maintenance Keyring',
    KeyRound,
    'Synthetic placeholder for a restricted record. Contains no credentials.',
  ],
  'node-community-audit': [
    'Reliability Audit',
    ClipboardCheck,
    'Independent checklist for failover behavior and repeatable simulations.',
  ],
  'node-release-v1': [
    'Benchmark v1.0',
    ChartNoAxesCombined,
    'A reproducible reference run across all four graph layouts.',
  ],
}

export function display(node: GraphNode) {
  const [short, Icon, description] = labels[node.id] ?? [node.label, Box, node.summary]
  const style = scopeStyles[node.scope] ?? { label: node.scope, color: '#a9b5ce' }
  return { short, Icon, description, ...style }
}

export const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
