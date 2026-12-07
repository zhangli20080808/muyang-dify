import records from '../../../generated/development.json'
import { Brand } from '../../../components/brand'
export default function UiUpgrade() {
  return (
    <main className="doc-page">
      <div className="flex items-center justify-between gap-4">
        <Brand />
        <a href="/development#ui" className="text-xs">
          ← 返回开发记录
        </a>
      </div>
      <h1>前端 UI 升级</h1>
      <p>设计规范、组件结构与实际验证记录。</p>
      <pre>{records.uiUpgrade}</pre>
    </main>
  )
}
