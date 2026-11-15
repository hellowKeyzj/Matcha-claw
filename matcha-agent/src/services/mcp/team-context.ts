import { AsyncLocalStorage } from 'node:async_hooks'
import { z } from 'zod/v4'

export const TeamToolBindingSchema = z
  .object({
    teamId: z.string(),
    runId: z.string(),
    roleId: z.string(),
    sessionRef: z.string(),
    endpoint: z.string(),
    agentId: z.string(),
    endpointSessionId: z.string(),
    requestId: z.string(),
    scope: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('observation') }).strict(),
      z
        .object({
          kind: z.literal('design'),
          designEpoch: z.string(),
          promptGeneration: z.string(),
        })
        .strict(),
      z
        .object({
          kind: z.literal('node'),
          nodeId: z.string(),
          nodeExecutionId: z.string(),
          deliveryId: z.string(),
        })
        .strict(),
    ]),
  })
  .strict()

export const TeamInputSchema = z
  .object({
    binding: TeamToolBindingSchema,
    sessionKey: z.string(),
    sessionId: z.uuid(),
    nativeRunId: z.uuid(),
  })
  .strict()
  .refine(
    input =>
      input.binding.endpointSessionId === input.sessionId &&
      input.sessionKey ===
        `matcha-agent:${input.binding.agentId}:${input.sessionId}`,
    'Team tool input must retain its native Session identity',
  )

export type TeamInput = z.infer<typeof TeamInputSchema>

const inputs = new AsyncLocalStorage<TeamInput | undefined>()
const teamTools = new Set([
  'team_graph_context',
  'team_graph_patch',
  'team_node_event',
  'team_approval_resolve',
  'team_run_decision_submit',
  'team_evidence_record',
])

export function withTeamInput<T>(
  input: TeamInput | undefined,
  callback: () => Promise<T>,
): Promise<T> {
  return inputs.run(input, callback)
}

export function teamInputMetadata(
  builtinMatchaStdio: boolean,
  toolName: string,
  toolCallId: string | undefined,
): Record<string, unknown> | undefined {
  if (!builtinMatchaStdio || !teamTools.has(toolName)) return undefined
  const input = inputs.getStore()
  if (!input) return undefined
  if (!toolCallId)
    throw new Error('Team tool invocation requires a tool call ID')
  return { 'matcha/teamInvocation': { ...input, toolCallId } }
}
