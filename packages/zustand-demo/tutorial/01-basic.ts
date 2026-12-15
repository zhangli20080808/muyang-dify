/**
 * 01 基础面：getState / setState / subscribe / updater 函数
 *
 * 这一节回答四个问题：
 *   1. store 怎么读、怎么写
 *   2. subscribe 什么时候触发（一次 set 只触发一次，即使你改了好几个字段）
 *   3. 为什么写入口接收"updater 函数"而不是"整份新 state"
 *   4. 怎么在 React 之外读最新值（避免闭包过期）
 */
import { createEditorStore, type Definition } from './store.ts'
import { expect, log, section, step } from './ui.ts'

export function run01() {
  section('01 基础面：读写、订阅、updater、闭包过期')

  const store = createEditorStore()
  const api = () => store.getState()

  step('读：getState() 拿到当前快照')
  log('初始节点数', api().definition.nodes.length)
  log('初始状态', api().status)

  step('写：所有变更都通过 actions，不直接 setState')
  let hits = 0
  const unsubscribe = store.subscribe(() => hits++)
  api().actions.edit((d) => ({
    ...d,
    nodes: [...d.nodes, { id: 'n-new', kind: 'llm', label: '新节点', x: 240, y: 320 }],
  }))
  log('一次 set，订阅触发次数', hits)
  expect('set 是同步的', api().definition.nodes.length, 5)
  expect('状态自动变成 dirty', api().status, 'dirty')
  unsubscribe()

  step('为什么写入口要收 updater 函数，而不是整份 definition')
  // ❌ 错误写法：先把 definition 取出来放变量里，两次修改再分别写回
  const staleSnapshot: Definition = api().definition
  api().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label: 'A' } : n)),
  }))
  api().actions.edit((d) => ({
    ...d,
    nodes: d.nodes.map((n) => (n.id === 'n-llm' ? { ...n, label: 'B' } : n)),
  }))
  log('闭包里那份旧快照的 label', staleSnapshot.nodes.find((n) => n.id === 'n-llm')?.label)
  log('store 里的真实 label', api().definition.nodes.find((n) => n.id === 'n-llm')?.label)
  console.log('   ↑ 旧快照永远是 A。若把 staleSnapshot 当"最新状态"再写回去，')
  console.log('     第二次修改就会把第一次覆盖掉——这就是你项目里')
  console.log('     editor-inspector.tsx 从 props 拿 definition 再 edit 的隐患。')
  console.log('     用 updater 函数时，updater 拿到的永远是 store 里的最新值。')

  step('引用相等即短路：没改就不触发订阅')
  let shortCircuit = 0
  const unsub2 = store.subscribe(() => shortCircuit++)
  api().actions.edit((d) => d) // 原样返回同一个引用
  log('updater 原样返回时触发次数', shortCircuit)
  expect('没有产生重渲染', shortCircuit, 0)
  unsub2()
}
