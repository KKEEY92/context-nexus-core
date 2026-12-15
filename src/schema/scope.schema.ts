import { z } from 'zod'

export const ScopeIdSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)
export const ScopeDefinitionSchema = z.strictObject({
  id: ScopeIdSchema,
  label: z.string().min(1).max(120).regex(/\S/),
  cloudAllowed: z.boolean(),
})
const list = z.array(ScopeIdSchema).max(32)
export const GatePolicySchema = z
  .strictObject({
    policyId: ScopeIdSchema,
    environment: z.enum(['local', 'cloud']),
    allowedScopes: list.optional(),
    blockedScopes: list.optional(),
    requireVerifiedEdges: z.boolean().optional(),
    stripDisallowedScopes: z.boolean().optional(),
    redactSourceRefs: z.boolean().optional(),
  })
  .superRefine((policy, ctx) => {
    if (
      policy.environment === 'cloud' &&
      [policy.stripDisallowedScopes, policy.requireVerifiedEdges, policy.redactSourceRefs].includes(false)
    ) {
      ctx.addIssue({ code: 'custom', message: 'A cloud policy cannot disable mandatory controls.' })
    }
  })
export type ScopeDefinition = z.infer<typeof ScopeDefinitionSchema>
export type GatePolicy = Readonly<
  Omit<z.infer<typeof GatePolicySchema>, 'allowedScopes' | 'blockedScopes'> & {
    allowedScopes?: readonly string[] | undefined
    blockedScopes?: readonly string[] | undefined
  }
>
export type AgentEnvironment = GatePolicy['environment']
