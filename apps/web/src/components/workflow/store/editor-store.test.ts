import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialDefinition } from '@zhiliu/workflow-schema'
import { createEditorStore } from './editor-store'
import { History } from '../draft/state'

function fixture() {
  const editor = createEditorStore('space', 'app')
  editor.store.setState({ definition: initialDefinition(), canEdit: true })
  return {
    ...editor,
    read: editor.store.getState,
    graph: () => editor.store.getState().definition!,
  }
}
test('编辑器隔离，字段分组，焦点切换与撤销后分叉', () => {
  const { actions, graph, read } = fixture()
  const other = fixture()
  const original = graph()
  const rename = (label: string, field = 'label') =>
    actions.updateNode({ ...graph().nodes[1], label }, field)
  for (let i = 1; i <= 20; i++) rename('文本' + i)
  assert.equal(graph().nodes[0], original.nodes[0])
  actions.moveHistory()
  assert.deepEqual(graph(), original)
  assert.equal(read().canRedo, true)
  rename('新内容')
  assert.equal(read().canUndo, true)
  assert.equal(read().canRedo, false)
  actions.finishField()
  rename('另一段')
  rename('不同字段', 'other')
  actions.moveHistory()
  assert.equal(graph().nodes[1].label, '另一段')
  actions.moveHistory()
  assert.equal(graph().nodes[1].label, '新内容')
  assert.deepEqual(other.graph(), original)
})
test('600ms 边界、持续操作、重做后再次输入', () => {
  const history = new History()
  const graph = initialDefinition()
  history.push(graph, 'a', 0)
  history.push(graph, 'a', 599)
  history.push(graph, 'a', 1199)
  history.push(graph, 'a', 2500, true)
  assert.equal(history.past.length, 2)
  history.undo(graph)
  history.redo(graph)
  history.push(graph, 'a', 2510)
  assert.equal(history.past.length, 3)
})
test('批量移动一步撤销，空移动不记历史，删除同步清理选中与关联边', () => {
  const { graph, read, actions, store } = fixture()
  const original = graph()
  actions.commitPositions(original.nodes)
  assert.equal(read().canUndo, false)
  actions.commitPositions(original.nodes.map((node) => ({ id: node.id, position: { x: 7, y: 8 } })))
  assert.equal(graph().nodes[0].position.x, 7)
  actions.moveHistory()
  assert.deepEqual(graph(), original)
  actions.selectNode('llm')
  actions.removeElements(['start', 'llm', 'end'], [])
  assert.deepEqual(
    graph().nodes.map((node) => node.id),
    ['start', 'end'],
  )
  assert.equal(graph().edges.length, 0)
  assert.equal(read().selected, '')
  actions.moveHistory()
  assert.deepEqual(graph(), original)
  store.setState({ canEdit: false })
  actions.removeElements(['llm'], [])
  actions.commitPositions([{ id: 'llm', position: { x: 2, y: 2 } }])
  actions.moveHistory(true)
  assert.deepEqual(graph(), original)
})
test('重挂载忽略旧请求，412 暂停写入，加载远端刷新版本，401 登录恢复最新快照', async (context) => {
  let dispose: (() => void) | undefined
  context.after(() => dispose?.())
  const browser = new EventTarget()
  const storage = new Map<string, string>()
  for (const [name, value] of Object.entries({
    window: browser,
    sessionStorage: {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    context.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  const attempts: string[] = []
  let revision = 1
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  let loads = 0
  context.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    let code = 200
    let data: unknown = { role: 'owner' }
    if (input.endsWith('/login')) data = { accessToken: 'test' }
    if (input.endsWith('/draft')) {
      const current = revision
      if (init.method === 'PUT') {
        attempts.push(new Headers(init.headers).get('If-Match')!)
        code = attempts.length === 1 ? 412 : attempts.length === 2 ? 401 : 200
        if (code === 200) revision++
      } else if (++loads === 1) await delayed
      data = {
        definition: initialDefinition(),
        revision: init.method === 'PUT' ? revision : current,
      }
    }
    return Response.json(
      { data, error: { message: 'fixture' } },
      { status: code, headers: { etag: '"' + revision + '"' } },
    )
  })
  const { store, actions } = createEditorStore('space', 'app')
  const first = actions.start()
  first()
  revision = 2
  const stop = actions.start()
  dispose = stop
  await tick()
  release()
  await tick()
  assert.equal(store.getState().revision, 2)
  actions.updateNode({ ...store.getState().definition!.nodes[1], label: 'first' })
  actions.save()
  await tick()
  assert.equal(store.getState().status, '版本冲突')
  actions.save()
  assert.equal(attempts.length, 1)
  revision = 3
  await actions.reload()
  assert.equal(store.getState().canUndo, false)
  assert.equal(store.getState().revision, 3)
  actions.updateNode({ ...store.getState().definition!.nodes[1], label: 'second' })
  actions.save()
  await tick()
  assert.equal(store.getState().status, '需要重新登录')
  actions.updateNode({ ...store.getState().definition!.nodes[1], label: 'latest' })
  await actions.signInAgain('test', 'fixture')
  await tick()
  assert.equal(store.getState().status, '已保存')
  assert.equal(store.getState().revision, 4)
  assert.deepEqual(attempts, ['"2"', '"3"', '"3"'])
  assert.equal(actions.hasUnsavedChanges(), false)
})
