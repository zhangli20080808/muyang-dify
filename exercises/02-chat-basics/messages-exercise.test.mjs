import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMessages } from './messages-exercise.mjs'
const history = [
  { role: 'user', content: '你好' },
  { role: 'assistant', content: '你好！' },
  { role: 'user', content: '用中文回答' },
]
test('保留系统要求、最近两条历史和最新问题', () => {
  const before = structuredClone(history)
  assert.deepEqual(buildMessages('简洁回答', history, '什么是工作流？', 2), [
    { role: 'system', content: '简洁回答' },
    ...history.slice(-2),
    { role: 'user', content: '什么是工作流？' },
  ])
  assert.deepEqual(history, before)
})
test('limit 为 0 时不携带历史', () => {
  assert.deepEqual(buildMessages('要求', history, '问题', 0), [
    { role: 'system', content: '要求' },
    { role: 'user', content: '问题' },
  ])
})
