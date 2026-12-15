/**
 * 03 工程细节：actions 引用稳定 / 历史合并窗口 / 在 React 之外用 store
 *
 * 这三件事决定"能不能放心 memo"和"撤销重做手感对不对"。
 */
import { createEditorStore } from './store.ts'
import { expect, log, section, step } from './ui.ts'

export async function run03() {
  section('03 工程细节：引用稳定、历史合并、React 外订阅')

  step('A：actions 必须引用稳定（否则 React.memo 全部失效）')
  const store = createEditorStore()
  const first = store.getState().actions
  store.getState().actions.setSelected('n-llm')
  store.getState().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label: 'X' } : n)),
  }))
  const second = store.getState().actions
  log('两次 getState().actions 是否同一引用', first === second)
  expect('actions 必须只创建一次', first === second, true)
  console.log('   ↑ 你项目现在的 useWorkflowDraft 每次渲染都新建 edit/save，')
  console.log('     所以子组件包 React.memo 一定失效。actions 进 store 后天然稳定。')

  step('B：历史合并窗口（修"每敲一个字一步历史"）')
  // 注入假时钟，让输出可复现、且不必真的等待
  let clock = 1_000_000
  const typeStore = createEditorStore({ now: () => clock })
  const typeInto = (label: string) => {
    clock += 80 // 模拟每次按键间隔 80ms
    typeStore
      .getState()
      .actions.edit(
        (d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label } : n)) }),
        { mergeKey: 'n-llm:label' },
      )
  }

  typeInto('h')
  typeInto('he')
  typeInto('hel')
  typeInto('hell')
  typeInto('hello')
  log('连打 5 个字符后的历史深度', typeStore.getState().actions.historyDepth())
  expect('5 次按键只记 1 步历史', typeStore.getState().actions.historyDepth().past, 1)

  clock += 800 // 停顿超过 600ms 合并窗口
  typeInto('hello!')
  log('停顿后再输入一次的历史深度', typeStore.getState().actions.historyDepth())
  expect('停顿后是新的一步', typeStore.getState().actions.historyDepth().past, 2)

  const undoOk = typeStore.getState().actions.undo()
  log(
    '撤销一次后的 label',
    typeStore.getState().definition.nodes.find((n) => n.id === 'n-llm')?.label,
  )
  expect(
    '撤销回到上一"步"，而不是上一个字符',
    typeStore.getState().definition.nodes.find((n) => n.id === 'n-llm')?.label,
    'hello',
  )
  expect('撤销返回 true', undoOk, true)

  step('C：一次拖拽 = 一步历史（松手提交）')
  const dragStore = createEditorStore()
  // 模拟拖拽过程中每一帧的位置变化：只改本地，不写 store
  let frame = { x: 480, y: 120 }
  for (let i = 0; i < 30; i++) frame = { x: frame.x + 4, y: frame.y + 1 }
  // 松手时一次性提交
  dragStore.getState().actions.commitPositions({ 'n-llm': frame })
  log('拖拽 30 帧后的历史深度', dragStore.getState().actions.historyDepth())
  expect('拖拽只压一步', dragStore.getState().actions.historyDepth().past, 1)
  dragStore.getState().actions.undo()
  log(
    '撤销后位置',
    dragStore.getState().definition.nodes.find((n) => n.id === 'n-llm'),
  )

  step('D：在 React 之外订阅（beforeunload / 自动保存这类副作用的落点）')
  const sideStore = createEditorStore()
  const seen: string[] = []
  const unsub = sideStore.subscribe(
    (s) => s.status,
    (status) => {
      seen.push(status)
      console.log(`   [副作用] status → ${status}`)
    },
  )
  sideStore.getState().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label: 'Y' } : n)),
  }))
  await sideStore.getState().actions.save()
  unsub()
  log('订阅到的状态序列', seen.join(' → '))
  expect('dirty → saving → saved', seen, ['dirty', 'saving', 'saved'])

  console.log('\n   ↑ 这类订阅和 React 生命周期无关，适合放 beforeunload、')
  console.log('     埋点、自动保存。放 store 里比放 useEffect 里更不容易漏清理。')
}
