import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialDefinition } from '@zhiliu/workflow-schema'
import { createNodeMapper, updateMeasurements } from './node-measurements'

test('拖动预览和提交后的新节点都保留宽高，草稿不包含视图字段', () => {
  const node = initialDefinition().nodes[1]
  const display = createNodeMapper(true, false)
  const first = display(node, new Map())
  const dimensions = { width: 186, height: 80 }
  const measurements = updateMeasurements(new Map(), [
    { type: 'dimensions', id: node.id, dimensions },
  ])
  const measured = display(node, measurements)
  assert.notEqual(first, measured)
  const position = { x: 20, y: 40 }
  const preview = { ...measured, position }
  const moved = { ...node, position }
  assert.deepEqual(preview.measured, dimensions)
  assert.deepEqual(display(moved, measurements).measured, dimensions)
  assert.deepEqual(createNodeMapper(false, true)(node, measurements).measured, dimensions)
  assert.equal('measured' in moved, false)
})

test('重复测量与位置变更复用原缓存，尺寸变化和删除只影响目标节点', () => {
  const dimensions = { width: 186, height: 80 }
  const initial = updateMeasurements(
    new Map(),
    ['start', 'llm'].map((id) => ({ type: 'dimensions', id, dimensions })),
  )
  assert.equal(
    updateMeasurements(initial, [
      { type: 'position', id: 'llm', position: { x: 15, y: 10 } },
      { type: 'dimensions', id: 'llm', dimensions },
    ]),
    initial,
  )
  const resized = updateMeasurements(initial, [
    { type: 'dimensions', id: 'llm', dimensions: { width: 200, height: 90 } },
  ])
  assert.equal(initial.get('start'), resized.get('start'))
  assert.equal(resized.get('llm')?.height, 90)
  assert.equal(updateMeasurements(resized, [{ type: 'remove', id: 'llm' }]).has('llm'), false)
})
