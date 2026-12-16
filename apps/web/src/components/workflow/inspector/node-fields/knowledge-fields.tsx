import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { type WorkflowNode } from '@zhiliu/workflow-schema'
import { useKnowledgeCatalog } from './use-knowledge-catalog'
import { field } from './fields'

export function KnowledgeFields({
  node,
  change,
  workspaceId,
}: {
  node: Extract<WorkflowNode, { kind: 'knowledge' }>
  change: (node: WorkflowNode) => void
  workspaceId: string
}) {
  const { bases, basesError, refreshKnowledgeBases } = useKnowledgeCatalog(workspaceId)
  return (
    <>
      <label>
        知识库
        <FormSelect
          placeholder="请选择知识库"
          clearable
          aria-label="知识库"
          value={node.config.knowledgeBaseId}
          onValueChange={(nextValue) =>
            change({
              ...node,
              config: { ...node.config, knowledgeBaseId: nextValue },
            })
          }
        >
          {node.config.knowledgeBaseId &&
            !bases.some((b) => b.id === node.config.knowledgeBaseId) && (
              <SelectItem value={node.config.knowledgeBaseId}>
                当前配置：{node.config.knowledgeBaseId}（目录中未找到）
              </SelectItem>
            )}
          {bases.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name} · {b.model}
            </SelectItem>
          ))}
        </FormSelect>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {/* 同标签页跳转：登录令牌按标签页保存，新标签页不会带登录态。 */}
        <a className="text-xs text-primary" href={`/w/${workspaceId}/knowledge`}>
          管理知识库
        </a>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void refreshKnowledgeBases()}
        >
          刷新知识库列表
        </Button>
      </div>
      {basesError && (
        <p role="alert" className="error">
          {basesError}
        </p>
      )}
      <small>
        从当前空间的知识库中选择，或手动填写 ID；查询可引用上游变量。输出 content 为资料， sources
        为来源，count 为命中数。
      </small>
      {field('知识库 ID', node.config.knowledgeBaseId, (knowledgeBaseId) =>
        change({ ...node, config: { ...node.config, knowledgeBaseId } }),
      )}
      {field(
        '查询内容',
        node.config.query,
        (query) => change({ ...node, config: { ...node.config, query } }),
        true,
      )}
      <label>
        Top K
        <Input
          type="number"
          min="1"
          max="100"
          value={node.config.topK}
          onChange={(e) =>
            change({
              ...node,
              config: {
                ...node.config,
                topK: Math.min(100, Math.max(1, Number(e.target.value))),
              },
            })
          }
        />
      </label>
    </>
  )
}
