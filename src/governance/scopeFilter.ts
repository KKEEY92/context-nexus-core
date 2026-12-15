import type { GatePolicy, ScopeDefinition } from '../schema/scope.schema.js'

const cloudCeiling = new Set(['public', 'architecture'])

export function scopeReason(scope: ScopeDefinition, policy: GatePolicy) {
  if (policy.blockedScopes?.includes(scope.id)) return 'BLOCKED_BY_SCOPE_DENYLIST'
  if (policy.environment === 'cloud' && (!cloudCeiling.has(scope.id) || !scope.cloudAllowed))
    return 'BLOCKED_BY_CLOUD_POLICY'
  if (policy.allowedScopes && !policy.allowedScopes.includes(scope.id)) return 'BLOCKED_BY_SCOPE_ALLOWLIST'
  return 'ALLOWED'
}
