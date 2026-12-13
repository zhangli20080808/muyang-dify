'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'

export default function ApiCommandGuide({ appId }: { appId: string }) {
  const [runId, setRunId] = useState('')
  const root = `http://127.0.0.1:4301/api/v1/invoke/apps/${encodeURIComponent(appId)}/runs`
  const commands = [
    {
      title: '1. 输入已保存的完整应用密钥（macOS zsh）',
      command: 'read -s "APP_API_KEY?粘贴完整应用 API Key 后按回车："; echo',
      ready: true,
    },
    {
      title: '2. 创建一次运行',
      command: `curl -sS -X POST '${root}' -H "Authorization: Bearer $APP_API_KEY" -H 'Content-Type: application/json' -d '{"inputs":{"query":"你好，请用一句话介绍工作流"}}'`,
      ready: true,
    },
    {
      title: '3. 查询这次运行',
      command: `curl -sS '${root}/${runId.trim() ? encodeURIComponent(runId.trim()) : 'RUN_ID'}' -H "Authorization: Bearer $APP_API_KEY"`,
      ready: !!runId.trim(),
    },
  ]
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('命令已复制，请到终端执行')
    } catch {
      toast.error('复制失败，请手动选中命令复制')
    }
  }
  return (
    <section className="space-y-4" aria-label="终端执行命令">
      <h3>终端执行命令</h3>
      <p className="text-sm">
        无需每次重新签发 Key。以下命令在同一个终端依次执行，创建与查询使用同一把 Key。每条 curl
        均为单行，避免续行丢失。
      </p>
      <label className="block text-sm">
        创建接口返回的 data.id（运行 ID）
        <Input
          value={runId}
          onChange={(e) => setRunId(e.target.value)}
          placeholder="粘贴本次创建响应中的 data.id，用于生成查询命令"
        />
      </label>
      {commands.map((c) => (
        <div key={c.title} className="space-y-2 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm">{c.title}</strong>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!c.ready}
              onClick={() => void copy(c.command)}
            >
              复制命令
            </Button>
          </div>
          <pre className="whitespace-pre-wrap break-all rounded-lg bg-muted p-3 text-xs select-all">
            {c.command}
          </pre>
        </div>
      ))}
      <p className="text-sm text-muted-foreground">
        示例 query 请按发布版本的开始节点字段修改。创建成功为 202，查询到 succeeded 后读取
        output；queued/running 时稍后再查询。这里只复制命令，不会自动执行或消耗模型额度。
      </p>
    </section>
  )
}
