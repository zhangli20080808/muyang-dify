import { Button } from '../ui/button'
import { Card, CardContent } from '../ui/card'
import type { useModelSettings } from './use-model-settings'

export function LocalModels({ settings }: { settings: ReturnType<typeof useModelSettings> }) {
  const { localModels, localMessage, busy, pending, refreshLocalModels } = settings
  return (
    <Card className="my-6">
      <CardContent className="space-y-3 p-5">
        <strong>本地 Ollama 生成模型</strong>
        <p>{localModels.length ? localModels.join('、') : '尚未发现可用的本地生成模型'}</p>
        <p className="text-xs">
          无需 API Key；工作流节点选择“本地 Ollama”。嵌入模型请在知识库配置中使用。
        </p>
        <Button variant="outline" disabled={busy} onClick={refreshLocalModels}>
          {pending === 'local-refresh' ? '检查中…' : '刷新本地模型'}
        </Button>
        {localMessage && <p role="status">{localMessage}</p>}
      </CardContent>
    </Card>
  )
}
