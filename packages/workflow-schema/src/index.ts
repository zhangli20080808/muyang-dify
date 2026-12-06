import { z } from 'zod'
const id = z.string().min(1).max(100)
const text = z.string().max(20000)
export const valueType = z.enum(['text', 'number', 'boolean'])
export const referenceSchema = z.object({ nodeId: id, field: id }).strict()
export type Reference = z.infer<typeof referenceSchema>
export const inputSchema = z
  .object({ name: z.string().max(100), type: valueType, required: z.boolean() })
  .strict()
export const outputSchema = z
  .object({ name: z.string().max(100), type: valueType, ref: referenceSchema.nullable() })
  .strict()
const common = {
  id,
  label: z.string().max(100),
  position: z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
}
export const nodeSchema = z.discriminatedUnion('kind', [
  z
    .object({
      ...common,
      kind: z.literal('start'),
      config: z.object({ inputs: z.array(inputSchema).max(100) }).strict(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('llm'),
      config: z
        .object({
          model: text,
          systemPrompt: text,
          userPrompt: text,
          temperature: z.number().min(0).max(2),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('http'),
      config: z
        .object({
          url: text,
          method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
          headers: z.record(z.string().max(4000)),
          body: text,
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('condition'),
      config: z
        .object({
          ref: referenceSchema.nullable(),
          operator: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains']),
          value: z.union([z.string().max(4000), z.number().finite(), z.boolean()]),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('knowledge'),
      config: z
        .object({ knowledgeBaseId: text, query: text, topK: z.number().int().min(1).max(100) })
        .strict(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('end'),
      config: z.object({ outputs: z.array(outputSchema).max(100) }).strict(),
    })
    .strict(),
])
export const definitionSchema = z
  .object({
    nodes: z.array(nodeSchema).max(200),
    edges: z
      .array(
        z
          .object({
            id,
            source: id,
            target: id,
            sourceHandle: z.string().max(100),
            targetHandle: z.literal('in'),
          })
          .strict(),
      )
      .max(1000),
  })
  .strict()
  .superRefine((d, ctx) => {
    for (const key of ['nodes', 'edges'] as const) {
      const ids = new Set<string>()
      d[key].forEach((item, i) => {
        if (ids.has(item.id))
          ctx.addIssue({ code: 'custom', path: [key, i, 'id'], message: 'ID 重复' })
        ids.add(item.id)
      })
    }
  })
export type Definition = z.infer<typeof definitionSchema>
export type WorkflowNode = z.infer<typeof nodeSchema>
export type NodeKind = WorkflowNode['kind']
export type Issue = {
  level: 'error' | 'info'
  code: string
  message: string
  nodeId?: string
  edgeId?: string
  path?: string
}
export const labels: Record<NodeKind, string> = {
  start: '开始',
  llm: '大模型',
  http: 'HTTP 请求',
  condition: '条件分支',
  knowledge: '知识检索',
  end: '结束',
}
export function createNode(kind: NodeKind, nodeId: string, x = 100, y = 100): WorkflowNode {
  const base = { id: nodeId, label: labels[kind], position: { x, y } }
  switch (kind) {
    case 'start':
      return {
        ...base,
        kind,
        config: { inputs: [{ name: 'query', type: 'text', required: true }] },
      }
    case 'llm':
      return {
        ...base,
        kind,
        config: { model: '', systemPrompt: '', userPrompt: '', temperature: 0.7 },
      }
    case 'http':
      return { ...base, kind, config: { url: '', method: 'GET', headers: {}, body: '' } }
    case 'condition':
      return { ...base, kind, config: { ref: null, operator: 'eq', value: '' } }
    case 'knowledge':
      return { ...base, kind, config: { knowledgeBaseId: '', query: '', topK: 5 } }
    case 'end':
      return { ...base, kind, config: { outputs: [] } }
  }
}
export function initialDefinition(): Definition {
  const llm = createNode('llm', 'llm', 420, 180)
  if (llm.kind === 'llm') llm.config.userPrompt = '{{start.query}}'
  const end = createNode('end', 'end', 760, 180)
  if (end.kind === 'end')
    end.config.outputs = [
      { name: 'answer', type: 'text', ref: { nodeId: 'llm', field: 'content' } },
    ]
  return {
    nodes: [createNode('start', 'start', 80, 180), llm, end],
    edges: [
      { id: 'e1', source: 'start', target: 'llm', sourceHandle: 'out', targetHandle: 'in' },
      { id: 'e2', source: 'llm', target: 'end', sourceHandle: 'out', targetHandle: 'in' },
    ],
  }
}
export function upstream(d: Definition, nodeId: string): Set<string> {
  const found = new Set<string>(),
    queue = [nodeId]
  while (queue.length) {
    const target = queue.pop()!
    for (const e of d.edges)
      if (e.target === target && !found.has(e.source)) {
        found.add(e.source)
        queue.push(e.source)
      }
  }
  found.delete(nodeId)
  return found
}
export function declaredOutputs(node: WorkflowNode): { name: string; type: string }[] {
  switch (node.kind) {
    case 'start':
      return node.config.inputs
    case 'llm':
      return [{ name: 'content', type: 'text' }]
    case 'http':
      return [
        { name: 'body', type: 'text' },
        { name: 'status', type: 'number' },
      ]
    case 'condition':
      return [{ name: 'result', type: 'boolean' }]
    case 'knowledge':
      return [{ name: 'content', type: 'text' }]
    case 'end':
      return []
  }
}
export function validateDefinition(d: Definition): { valid: boolean; issues: Issue[] } {
  const issues: Issue[] = [],
    nodes = new Map(d.nodes.map((n) => [n.id, n]))
  const error = (code: string, message: string, extra: Partial<Issue> = {}) =>
    issues.push({ level: 'error', code, message, ...extra })
  for (const kind of ['start', 'end'])
    if (d.nodes.filter((n) => n.kind === kind).length !== 1)
      error('TERMINAL_COUNT', `必须有且仅有一个${kind === 'start' ? '开始' : '结束'}节点`)
  const signatures = new Set<string>(),
    indegree = new Map(d.nodes.map((n) => [n.id, 0]))
  for (const e of d.edges) {
    const s = nodes.get(e.source),
      t = nodes.get(e.target),
      extra = { edgeId: e.id }
    if (!s || !t) {
      error('EDGE_NODE', '连线端点不存在', extra)
      continue
    }
    if (s.id === t.id) error('SELF_EDGE', '节点不能连接自身', extra)
    if (
      s.kind === 'end' ||
      t.kind === 'start' ||
      !(s.kind === 'condition' ? ['true', 'false'] : ['out']).includes(e.sourceHandle) ||
      e.targetHandle !== 'in'
    )
      error('PORT', '连线端口无效', extra)
    const signature = JSON.stringify([e.source, e.target, e.sourceHandle, e.targetHandle])
    if (signatures.has(signature)) error('DUPLICATE_EDGE', '重复连线', extra)
    signatures.add(signature)
    indegree.set(t.id, indegree.get(t.id)! + 1)
  }
  const queue = [...indegree].filter(([, v]) => v === 0).map(([k]) => k)
  let visited = 0
  while (queue.length) {
    const n = queue.pop()!
    visited++
    for (const e of d.edges)
      if (e.source === n && nodes.has(e.target)) {
        const v = indegree.get(e.target)! - 1
        indegree.set(e.target, v)
        if (v === 0) queue.push(e.target)
      }
  }
  if (visited !== d.nodes.length) error('CYCLE', '流程存在环')
  const walk = (roots: string[], reverse = false) => {
    const found = new Set(roots),
      q = [...roots]
    while (q.length) {
      const n = q.pop()!
      for (const e of d.edges) {
        const from = reverse ? e.target : e.source,
          to = reverse ? e.source : e.target
        if (from === n && !found.has(to)) {
          found.add(to)
          q.push(to)
        }
      }
    }
    return found
  }
  const reachable = walk(d.nodes.filter((n) => n.kind === 'start').map((n) => n.id)),
    toEnd = walk(
      d.nodes.filter((n) => n.kind === 'end').map((n) => n.id),
      true,
    )
  for (const n of d.nodes) {
    const extra = { nodeId: n.id },
      ancestors = upstream(d, n.id)
    if (!reachable.has(n.id) || !toEnd.has(n.id))
      error('UNREACHABLE', '节点必须位于开始到结束的路径上', extra)
    const checkRef = (ref: Reference | null, path: string, expected?: string) => {
      if (!ref) {
        error('REFERENCE_REQUIRED', '请选择上游变量', { ...extra, path })
        return undefined
      }
      const source = nodes.get(ref.nodeId),
        output = source && declaredOutputs(source).find((o) => o.name === ref.field)
      if (!ancestors.has(ref.nodeId) || !output)
        error('REFERENCE', '变量必须来自上游节点声明的输出', { ...extra, path })
      else if (expected && expected !== output.type)
        error('TYPE', '变量类型不匹配', { ...extra, path })
      return output?.type
    }
    const template = (s: string, path: string) => {
      const tokens = [...s.matchAll(/\{\{([^{}]*)\}\}/g)]
      for (const m of tokens) {
        const parts = m[1].trim().split('.')
        if (parts.length !== 2)
          error('TEMPLATE', '变量格式应为 {{nodeId.field}}', { ...extra, path })
        else checkRef({ nodeId: parts[0], field: parts[1] }, path)
      }
      if (s.replace(/\{\{[^{}]*\}\}/g, '').match(/\{\{|\}\}/))
        error('TEMPLATE', '模板括号不完整', { ...extra, path })
    }
    const names = (items: { name: string }[], path: string) => {
      const seen = new Set<string>()
      for (const item of items) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(item.name) || seen.has(item.name))
          error('FIELD_NAME', '字段名称需唯一且为英文字母、数字或下划线', { ...extra, path })
        seen.add(item.name)
      }
    }
    switch (n.kind) {
      case 'start':
        names(n.config.inputs, 'config.inputs')
        break
      case 'end':
        names(n.config.outputs, 'config.outputs')
        if (!n.config.outputs.length) error('OUTPUT_REQUIRED', '请添加输出字段', extra)
        n.config.outputs.forEach((o, i) => checkRef(o.ref, `config.outputs.${i}.ref`, o.type))
        break
      case 'llm':
        if (!n.config.model.trim())
          error('MODEL_REQUIRED', '模型标识待配置', { ...extra, path: 'config.model' })
        if (!n.config.userPrompt.trim()) error('PROMPT_REQUIRED', '用户提示词不能为空', extra)
        template(n.config.systemPrompt, 'config.systemPrompt')
        template(n.config.userPrompt, 'config.userPrompt')
        issues.push({
          level: 'info',
          code: 'RESOURCE_UNVERIFIED',
          message: '模型资源尚未接入，未验证实际可用性',
          ...extra,
        })
        break
      case 'http':
        if (!/^https?:\/\//i.test(n.config.url))
          error('URL', '请配置 http 或 https URL', { ...extra, path: 'config.url' })
        template(n.config.url, 'config.url')
        template(n.config.body, 'config.body')
        Object.values(n.config.headers).forEach((v) => template(v, 'config.headers'))
        break
      case 'knowledge':
        if (!n.config.knowledgeBaseId.trim() || !n.config.query.trim())
          error('KNOWLEDGE_REQUIRED', '请配置知识库标识和查询内容', extra)
        template(n.config.query, 'config.query')
        issues.push({
          level: 'info',
          code: 'RESOURCE_UNVERIFIED',
          message: '知识库资源尚未接入，未验证实际可用性',
          ...extra,
        })
        break
      case 'condition': {
        const type = checkRef(n.config.ref, 'config.ref'),
          actual = typeof n.config.value === 'string' ? 'text' : typeof n.config.value
        if (type && type !== actual) error('TYPE', '比较值与变量类型不匹配', extra)
        if (['gt', 'gte', 'lt', 'lte'].includes(n.config.operator) && type !== 'number')
          error('OPERATOR_TYPE', '大小比较仅支持数字', extra)
        if (n.config.operator === 'contains' && type !== 'text')
          error('OPERATOR_TYPE', '包含运算仅支持文本', extra)
        for (const branch of ['true', 'false'])
          if (!d.edges.some((e) => e.source === n.id && e.sourceHandle === branch))
            error('BRANCH_REQUIRED', `缺少 ${branch} 分支出口`, extra)
        break
      }
    }
  }
  return { valid: !issues.some((i) => i.level === 'error'), issues }
}
