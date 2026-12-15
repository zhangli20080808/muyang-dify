import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildPrompt } from './prompt-exercise.mjs'
test('提示词包含三个去除首尾空白的部分', () => {
  const result = buildPrompt({ task: ' 总结 ', context: ' 会议记录 ', format: ' 列表 ' })
  assert.match(result, /总结/)
  assert.match(result, /会议记录/)
  assert.match(result, /列表/)
  assert.doesNotMatch(result, /  总结|总结  /)
})
test('任一部分为空白时拒绝生成', () => {
  assert.throws(() => buildPrompt({ task: ' ', context: '资料', format: '列表' }))
  assert.throws(() => buildPrompt({ task: '总结', context: '', format: '列表' }))
  assert.throws(() => buildPrompt({ task: '总结', context: '资料', format: ' ' }))
})
