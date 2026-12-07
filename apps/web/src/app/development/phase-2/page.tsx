import records from '../../../generated/development.json'
import { Brand } from '../../../components/brand'
export default function PhaseRecord() {
  return (
    <main className="doc-page">
      <div className="flex items-center justify-between gap-4">
        <Brand />
        <a href="/development#phase2" className="text-xs">
          ← 返回开发记录
        </a>
      </div>
      <h1>第二期 · 应用管理与工作流编辑</h1>
      <p>设计、接口与实际验证记录。完整数据库和接口目录见开发记录。</p>
      <pre>{records.phase2}</pre>
    </main>
  )
}
