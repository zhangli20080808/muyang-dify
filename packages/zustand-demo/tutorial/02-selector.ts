/**
 * 02 核心：selector 订阅粒度
 *
 * 这一节是整个 zustand 用法的分水岭，也是你项目里"拖一个节点全树重渲染"的解药。
 * 三个事实：
 *   A. 全量订阅（等价于 useEditor(s => s)）会在任何字段变化时触发
 *   B. selector 订阅只在"选出来的值"变化时触发，用 Object.is 比较
 *   C. selector 返回对象/数组时，每次都是新引用 → B 的保护失效，必须配 shallow
 *
 * 在 React 里，subscribe 换成 useStore(store, selector)，规则完全一致。
 */
import { shallow } from 'zustand/shallow'
import { createEditorStore, type EditorState } from './store.ts'
import { expect, log, section, step } from './ui.ts'

const pickNode = (id: string) => (state: EditorState) =>
  state.definition.nodes.find((node) => node.id === id)

export function run02() {
  section('02 selector：为什么"改一个节点"不该重渲染整棵树')

  const store = createEditorStore()
  const api = () => store.getState()

  step('A/B：全量订阅 vs 字段订阅')
  let allHits = 0
  let countHits = 0
  let selectedHits = 0

  const unAll = store.subscribe(() => allHits++)
  const unCount = store.subscribe(
    (s) => s.definition.nodes.length,
    () => countHits++,
  )
  const unSelected = store.subscribe(
    (s) => s.selected,
    () => selectedHits++,
  )

  api().actions.setSelected('n-llm')
  api().actions.setSelected('')
  api().actions.setSelected('n-llm')

  log('全量订阅触发', allHits)
  log('节点数订阅触发', countHits)
  log('选中项订阅触发', selectedHits)
  expect('全量订阅：3 次 set 全部收到', allHits, 3)
  expect('节点数不变 → 一次都不触发', countHits, 0)
  expect('只订阅 selected → 三次都触发', selectedHits, 3)

  step('C：按节点订阅（这就是 Inspector 该用的写法）')
  let llmHits = 0
  let knowledgeHits = 0
  store.subscribe(pickNode('n-llm'), () => llmHits++)
  store.subscribe(pickNode('n-knowledge'), () => knowledgeHits++)

  // 改"知识检索"这个节点
  api().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-knowledge' ? { ...n, label: '知识检索 v2' } : n)),
  }))
  log('改知识检索后，n-llm 的订阅触发', llmHits)
  log('改知识检索后，n-knowledge 的订阅触发', knowledgeHits)
  expect('没被改的节点不重渲染', llmHits, 0)
  expect('被改的节点重渲染一次', knowledgeHits, 1)

  // 再改 n-llm 自己
  api().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label: 'LLM v2' } : n)),
  }))
  log('改 n-llm 后，n-llm 的订阅触发', llmHits)
  expect('自己变了才重渲染', llmHits, 1)

  unAll()
  unCount()
  unSelected()

  step('C 的前提：编辑时未变节点必须保持对象引用')
  const before = api().definition.nodes
  api().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label: 'LLM v3' } : n)),
  }))
  const after = api().definition.nodes
  log('未变节点是否同一引用', before[0] === after[0])
  expect('必须是同一引用，否则按节点订阅全部失效', before[0] === after[0], true)
  console.log('   ↑ 你项目里 editor-inspector.tsx 的 `n.id === updated.id ? updated : n`')
  console.log('     正是维持这个不变量的关键，别在执行重构时把它改掉。')

  step('D：selector 返回对象时的陷阱（最常见的 zustand 性能 bug）')
  const store2 = createEditorStore()
  let rawHits = 0
  let shallowHits = 0

  // 每次返回 { status, canUndo } 都是新对象 → Object.is 必然不等 → 每次都触发
  store2.subscribe(
    (s) => ({ status: s.status, canUndo: s.canUndo }),
    () => rawHits++,
  )
  // 配上 shallow（逐 key 浅比较）才符合直觉
  store2.subscribe(
    (s) => ({ status: s.status, canUndo: s.canUndo }),
    () => shallowHits++,
    { equalityFn: shallow },
  )

  // 只改 selected，上面两个字段都没变
  store2.getState().actions.setSelected('n-llm')
  store2.getState().actions.setSelected('')

  log('对象 selector（无 shallow）触发', rawHits)
  log('对象 selector（配 shallow）触发', shallowHits)
  expect('没有 shallow 时会误触发', rawHits, 2)
  expect('配了 shallow 才正确', shallowHits, 0)
  console.log('   ↑ 在 React 里对应 useShallow：')
  console.log('     useEditor(useShallow(s => ({ status: s.status, canUndo: s.canUndo })))')
  console.log('     但优先做法是"一次只订阅一个原子字段"，能不用 shallow 就不用。')
}
