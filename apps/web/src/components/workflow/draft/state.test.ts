import { test } from 'node:test'
import assert from 'node:assert/strict'
import { History, SaveQueue } from './state'
import { initialDefinition } from '@zhiliu/workflow-schema'
test('history caps at 50, redo invalidates on new edit', () => {
  const h = new History(),
    d = initialDefinition()
  for (let i = 0; i < 60; i++) h.push(d)
  assert.equal(h.past.length, 50)
  assert.ok(h.undo(d))
  assert.ok(h.redo(d))
  h.undo(d)
  h.push(d)
  assert.equal(h.future.length, 0)
})
test('one save in flight, only latest queued snapshot sent', async () => {
  const sent: number[] = []
  let release!: () => void
  const q = new SaveQueue<number>(
    async (n) => {
      sent.push(n)
      if (n === 1) await new Promise<void>((r) => (release = r))
    },
    () => assert.fail(),
  )
  q.enqueue(1)
  q.enqueue(2)
  q.enqueue(3)
  assert.deepEqual(sent, [1])
  release()
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(sent, [1, 3])
  assert.equal(q.running, false)
})
test('failure pauses and preserves latest edit for retry', async () => {
  let fail = true
  const sent: number[] = []
  const q = new SaveQueue<number>(
    async (n) => {
      if (fail) throw Error('offline')
      sent.push(n)
    },
    () => {},
  )
  q.enqueue(1)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(q.paused, true)
  q.enqueue(2)
  assert.equal(q.latest, 2)
  fail = false
  q.retry()
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(sent, [2])
})
