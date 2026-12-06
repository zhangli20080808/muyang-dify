import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initialDefinition,
  definitionSchema,
  validateDefinition,
  createNode,
  upstream,
} from './index'
test('未配置模型可以保存，但完整性校验失败', () => {
  const d = initialDefinition()
  assert.equal(definitionSchema.safeParse(d).success, true)
  assert.equal(validateDefinition(d).valid, false)
  assert.ok(validateDefinition(d).issues.some((i) => i.code === 'MODEL_REQUIRED'))
})
test('拒绝重复 ID 和未知节点类型', () => {
  const d = initialDefinition()
  d.nodes.push(d.nodes[0])
  assert.equal(definitionSchema.safeParse(d).success, false)
  assert.equal(
    definitionSchema.safeParse({ nodes: [{ kind: 'execute' }], edges: [] }).success,
    false,
  )
})
test('环和无效端口有明确问题定位', () => {
  const d = initialDefinition()
  d.edges.push({
    id: 'cycle',
    source: 'llm',
    target: 'start',
    sourceHandle: 'out',
    targetHandle: 'in',
  })
  const result = validateDefinition(d)
  assert.ok(result.issues.some((i) => i.code === 'CYCLE'))
  assert.ok(result.issues.some((i) => i.code === 'PORT' && i.edgeId === 'cycle'))
})
test('引用必须是上游声明的输出，输出类型必须匹配', () => {
  const d = initialDefinition(),
    end = d.nodes.find((n) => n.kind === 'end')!
  assert.deepEqual([...upstream(d, 'end')].sort(), ['llm', 'start'])
  if (end.kind === 'end') {
    end.config.outputs[0].type = 'number'
    assert.ok(validateDefinition(d).issues.some((i) => i.code === 'TYPE'))
    end.config.outputs[0].ref = { nodeId: 'start', field: 'missing' }
    assert.ok(validateDefinition(d).issues.some((i) => i.code === 'REFERENCE'))
  }
})
test('条件节点要求两个出口且不允许布尔值做大小比较', () => {
  const d = initialDefinition(),
    n = createNode('condition', 'check')
  if (n.kind === 'condition') {
    n.config.ref = { nodeId: 'start', field: 'query' }
    n.config.operator = 'gt'
  }
  d.nodes.push(n)
  d.edges.push({
    id: 'check',
    source: 'start',
    target: 'check',
    sourceHandle: 'out',
    targetHandle: 'in',
  })
  const issues = validateDefinition(d).issues
  assert.equal(issues.filter((i) => i.code === 'BRANCH_REQUIRED').length, 2)
  assert.ok(issues.some((i) => i.code === 'OPERATOR_TYPE'))
})
