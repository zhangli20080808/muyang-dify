import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { TabsContent } from '../../ui/tabs'
import { providerNames } from '../shared'

import type { useKnowledgeDetail } from './use-knowledge-detail'

export function KnowledgeSettingsTab({
  knowledgeDetail,
  workspaceId,
}: {
  knowledgeDetail: ReturnType<typeof useKnowledgeDetail>
  workspaceId: string
}) {
  const { base, connectionName, copied, setCopied } = knowledgeDetail
  if (!base) return null
  return (
    <TabsContent value="settings" className="space-y-5 pt-4">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">嵌入来源</dt>
          <dd className="mt-1 text-sm">
            {providerNames[base.provider]}
            {connectionName && ` · ${connectionName}`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">嵌入模型</dt>
          <dd className="mt-1 text-sm">{base.model}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">向量维度</dt>
          <dd className="mt-1 text-sm">{base.dimensions}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">创建时间</dt>
          <dd className="mt-1 text-sm">{new Date(base.createdAt).toLocaleString()}</dd>
        </div>
      </dl>
      <div>
        <dt className="text-xs text-muted-foreground">知识库 ID</dt>
        <dd className="mt-1 flex flex-wrap items-center gap-2">
          <code className="break-all rounded bg-muted px-2 py-1 text-xs">{base.id}</code>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              navigator.clipboard
                .writeText(base.id)
                .then(() => {
                  toast.success('知识库 ID 已复制')
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                })
                .catch(() => toast.error('无法复制，请手动选择 ID'))
            }
          >
            {copied ? '已复制' : '复制 ID'}
          </Button>
        </dd>
      </div>
      <p className="text-xs text-muted-foreground">
        在工作流的知识检索节点中选择此知识库即可使用。索引配置创建后不可修改；更换嵌入模型或维度，请新建知识库并重新上传。
      </p>
      <a href={`/w/${workspaceId}/models`} className="block text-xs text-primary">
        管理模型连接 ↗
      </a>
    </TabsContent>
  )
}
