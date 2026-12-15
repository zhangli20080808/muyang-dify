import {
  definitionSchema,
  validateDefinition,
  type Definition,
  type WorkflowNode,
  type Reference,
} from '@zhiliu/workflow-schema'
export type Values = Record<string, string | number | boolean>
export type Usage = { inputTokens?: number; outputTokens?: number }
export type ModelRequest = {
  connectionId?: string
  model: string
  systemPrompt: string
  userPrompt: string
  temperature: number
  signal: AbortSignal
  onDelta?: (text: string) => Promise<void>
}
export interface ModelGateway {
  generate(request: ModelRequest): Promise<{ content: string; usage?: Usage }>
}
export type ExecutionEvent = {
  nodeId: string
  status: 'running' | 'streaming' | 'succeeded' | 'skipped' | 'failed'
  output?: Values
  usage?: Usage
  errorCode?: string
}
export class ExecutionError extends Error {
  constructor(
    public code: string,
    public nodeId?: string,
  ) {
    super(code)
  }
}
import { withCatalog } from './tool'
const supported = new Set(['start', 'llm', 'condition', 'end', 'knowledge'])
export function assertExecutable(definition: Definition) {
  const parsed = definitionSchema.safeParse(definition)
  if (!parsed.success) throw new ExecutionError('INVALID_DEFINITION')
  if (!validateDefinition(parsed.data).valid) throw new ExecutionError('INVALID_CONFIGURATION')
  const unsupported = parsed.data.nodes.find((n) => !supported.has(n.kind))
  if (unsupported) throw new ExecutionError('UNSUPPORTED_NODE', unsupported.id)
}
export function validateInputs(
  start: Extract<WorkflowNode, { kind: 'start' }>,
  inputs: unknown,
): Values {
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs))
    throw new ExecutionError('INVALID_INPUTS', start.id)
  const provided = inputs as Record<string, unknown>,
    out: Values = {}
  for (const field of start.config.inputs) {
    const value = provided[field.name]
    if (value === undefined) {
      if (field.required) throw new ExecutionError('REQUIRED_INPUT', start.id)
      continue
    }
    const type = field.type === 'text' ? 'string' : field.type
    if (
      typeof value !== type ||
      (typeof value === 'number' && !Number.isFinite(value)) ||
      (typeof value === 'string' && value.length > 20000)
    )
      throw new ExecutionError('INPUT_TYPE', start.id)
    Object.defineProperty(out, field.name, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }
  if (Object.keys(provided).some((key) => !start.config.inputs.some((f) => f.name === key)))
    throw new ExecutionError('UNKNOWN_INPUT', start.id)
  return out
}
export async function executeWorkflow(
  definition: Definition,
  inputs: unknown,
  model: ModelGateway,
  signal: AbortSignal,
  onEvent: (event: ExecutionEvent) => Promise<void> = async () => {},
  knowledge?: (id: string, query: string, topK: number, signal: AbortSignal) => Promise<Values>,
): Promise<Values> {
  // No caller can change an in-flight run by mutating its draft object.
  const d = structuredClone(definition)
  assertExecutable(d)
  const start = d.nodes.find((n) => n.kind === 'start') as Extract<WorkflowNode, { kind: 'start' }>
  const validated = validateInputs(start, inputs)
  const outputs = new Map<string, Values>(),
    settled = new Set<string>(),
    activeEdges = new Set<string>()
  const ref = (r: Reference | null): string | number | boolean => {
    if (!r) throw new ExecutionError('MISSING_REFERENCE')
    const source = outputs.get(r.nodeId)
    if (!source || !Object.hasOwn(source, r.field))
      throw new ExecutionError('UNAVAILABLE_REFERENCE')
    return source[r.field]
  }
  const template = (value: string) =>
    value.replace(/\{\{([^{}]*)\}\}/g, (_, token: string) => {
      const [nodeId, field] = token.trim().split('.')
      return String(ref({ nodeId, field }))
    })
  let final: Values | undefined
  while (settled.size < d.nodes.length) {
    if (signal.aborted) throw new ExecutionError('CANCELLED')
    const node = d.nodes.find(
      (n) =>
        !settled.has(n.id) &&
        d.edges.filter((e) => e.target === n.id).every((e) => settled.has(e.source)),
    )
    if (!node) throw new ExecutionError('INVALID_GRAPH')
    const incoming = d.edges.filter((e) => e.target === node.id)
    if (node.kind !== 'start' && !incoming.some((e) => activeEdges.has(e.id))) {
      settled.add(node.id)
      await onEvent({ nodeId: node.id, status: 'skipped' })
      continue
    }
    await onEvent({ nodeId: node.id, status: 'running' })
    try {
      let output: Values = {},
        usage: Usage | undefined,
        branch: string | undefined
      switch (node.kind) {
        case 'start':
          output = validated
          break
        case 'llm': {
          const request: ModelRequest = {
            model: node.config.model,
            connectionId: node.config.connectionId,
            systemPrompt: template(node.config.systemPrompt),
            userPrompt: template(node.config.userPrompt),
            temperature: node.config.temperature,
            signal,
            onDelta: async (content) => {
              await onEvent({ nodeId: node.id, status: 'streaming', output: { content } })
            },
          }
          const result =
            node.config.tool === 'catalog'
              ? await withCatalog(model, request)
              : await model.generate(request)
          if (typeof result.content !== 'string' || result.content.length > 200000)
            throw new ExecutionError('INVALID_MODEL_OUTPUT')
          output = { content: result.content }
          usage = result.usage
          break
        }
        case 'knowledge': {
          if (!knowledge) throw new ExecutionError('KNOWLEDGE_UNAVAILABLE')
          output = await knowledge(
            node.config.knowledgeBaseId,
            template(node.config.query),
            node.config.topK,
            signal,
          )
          break
        }
        case 'condition': {
          const left = ref(node.config.ref),
            right = node.config.value
          if (typeof left !== typeof right) throw new ExecutionError('COMPARISON_TYPE')
          let result: boolean
          switch (node.config.operator) {
            case 'eq':
              result = left === right
              break
            case 'ne':
              result = left !== right
              break
            case 'contains':
              if (typeof left !== 'string' || typeof right !== 'string')
                throw new ExecutionError('COMPARISON_TYPE')
              result = left.includes(right)
              break
            default:
              if (typeof left !== 'number' || typeof right !== 'number')
                throw new ExecutionError('COMPARISON_TYPE')
              result =
                node.config.operator === 'gt'
                  ? left > right
                  : node.config.operator === 'gte'
                    ? left >= right
                    : node.config.operator === 'lt'
                      ? left < right
                      : left <= right
          }
          output = { result }
          branch = String(result)
          break
        }
        case 'end':
          for (const field of node.config.outputs) {
            const value = ref(field.ref)
            if (typeof value !== (field.type === 'text' ? 'string' : field.type))
              throw new ExecutionError('OUTPUT_TYPE')
            Object.defineProperty(output, field.name, {
              value,
              enumerable: true,
              writable: true,
              configurable: true,
            })
          }
          final = output
          break
        default:
          throw new ExecutionError('UNSUPPORTED_NODE')
      }
      if (signal.aborted) throw new ExecutionError('CANCELLED')
      outputs.set(node.id, output)
      settled.add(node.id)
      for (const edge of d.edges.filter((e) => e.source === node.id))
        if (branch === undefined || edge.sourceHandle === branch) activeEdges.add(edge.id)
      await onEvent({ nodeId: node.id, status: 'succeeded', output, usage })
    } catch (error) {
      const safe =
        error instanceof ExecutionError
          ? error
          : new ExecutionError(signal.aborted ? 'CANCELLED' : 'NODE_FAILED')
      safe.nodeId = node.id
      await onEvent({ nodeId: node.id, status: 'failed', errorCode: safe.code })
      throw safe
    }
  }
  if (!final) throw new ExecutionError('NO_OUTPUT')
  return final
}
export { OpenAICompatibleGateway } from './openai-compatible'

export type { Definition } from '@zhiliu/workflow-schema'

export { OpenAIResponsesGateway } from './openai-responses'
