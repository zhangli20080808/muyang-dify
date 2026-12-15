/**
 * tutorial 入口：先跑通全部断言，再看 app/ 里的 React 版本。
 *
 *   cd zustand-demo && npm install && npm run tutorial
 *
 * 每一条 ✗ 都会让进程退出码变成 1，方便当自检脚本用。
 */
import { run01 } from './01-basic.ts'
import { run02 } from './02-selector.ts'
import { run03 } from './03-outside-react.ts'

console.log(`
╔══════════════════════════════════════════════════════════════╗
║  zustand 学习 demo —— 与 muyang-dify 工作流编辑器同构         ║
║  三节：基础面 → selector 粒度 → 工程细节                      ║
╚══════════════════════════════════════════════════════════════╝
`)

run01()
run02()
await run03()

console.log(`
${'─'.repeat(64)}
跑完了。若上面没有出现 ✗，说明 demo 的行为与设计一致。
下一步：把 app/ 目录拷进 apps/web，看 React 版的渲染计数对比。
`)
