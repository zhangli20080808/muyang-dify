import { Checkbox } from '@/components/ui/choice'
import { Button } from '../../../ui/button'
import { RangeSlider } from '../../../ui/range-slider'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { type WorkflowNode } from '@zhiliu/workflow-schema'
import { useModelCatalog } from './use-model-catalog'
import { field } from './fields'

export function LlmFields({
  node,
  change,
  workspaceId,
}: {
  node: Extract<WorkflowNode, { kind: 'llm' }>
  change: (node: WorkflowNode) => void
  workspaceId: string
}) {
  const { catalog, catalogError, refreshModelCatalog } = useModelCatalog(workspaceId)
  return (
    <>
      <label>
        模型选择
        <FormSelect
          aria-label="模型选择"
          value={JSON.stringify([node.config.connectionId ?? '', node.config.model])}
          onValueChange={(nextValue) => {
            const [connectionId, model] = JSON.parse(nextValue)
            const { connectionId: old, ...config } = node.config
            change({
              ...node,
              config: { ...config, model, ...(connectionId ? { connectionId } : {}) },
            })
          }}
        >
          <SelectItem value={JSON.stringify(['', ''])}>请选择模型</SelectItem>
          {node.config.model &&
            !catalog?.connections?.some(
              (c) => c.connectionId === node.config.connectionId && c.model === node.config.model,
            ) &&
            (node.config.connectionId || !catalog?.models.includes(node.config.model)) && (
              <SelectItem
                value={JSON.stringify([node.config.connectionId ?? '', node.config.model])}
              >
                当前配置：{node.config.model}（目录不可用）
              </SelectItem>
            )}
          {(catalog?.legacyConfigured === false ? [] : catalog?.models)?.map((model) => (
            <SelectItem key={'legacy:' + model} value={JSON.stringify(['', model])}>
              {catalog?.localModels?.includes(model) ? '本地 Ollama' : '服务端配置'} · {model}
            </SelectItem>
          ))}
          {catalog?.connections?.map((c) => (
            <SelectItem
              key={c.connectionId + ':' + c.model}
              value={JSON.stringify([c.connectionId, c.model])}
            >
              {c.connectionName} · {c.model}
            </SelectItem>
          ))}
        </FormSelect>
      </label>
      {catalogError && (
        <p role="alert" className="error">
          {catalogError}
        </p>
      )}
      {/* 同标签页跳转：登录令牌按标签页保存，新标签页不会带登录态。 */}
      <a className="text-xs text-primary" href={`/w/${workspaceId}/models`}>
        管理模型服务
      </a>
      <small>密钥由服务端管理，节点只保存连接 ID 和模型标识。</small>
      <Button type="button" variant="ghost" size="sm" onClick={() => void refreshModelCatalog()}>
        刷新模型目录
      </Button>
      {field(
        '系统提示词',
        node.config.systemPrompt,
        (systemPrompt) => change({ ...node, config: { ...node.config, systemPrompt } }),
        true,
      )}
      {field(
        '用户提示词',
        node.config.userPrompt,
        (userPrompt) => change({ ...node, config: { ...node.config, userPrompt } }),
        true,
      )}
      <label className="flex gap-2 items-center">
        <Checkbox
          checked={node.config.tool === 'catalog'}
          onChange={(e) =>
            change({
              ...node,
              config: { ...node.config, tool: e.target.checked ? 'catalog' : undefined },
            })
          }
        />
        图书库存查询（示例，额外一次模型调用）
      </label>
      {catalog?.connections?.find((c) => c.connectionId === node.config.connectionId)
        ?.apiProtocol === 'responses' ? (
        <small>Responses 连接使用模型默认采样设置，不发送 Temperature。</small>
      ) : (
        <label>
          <span className="flex items-center justify-between gap-2">
            采样温度{' '}
            <span className="rounded-md bg-muted px-2 py-0.5 text-xs tabular-nums">
              {node.config.temperature}
            </span>
          </span>
          <RangeSlider
            min={0}
            max={2}
            step="0.1"
            value={node.config.temperature}
            onChange={(e) =>
              change({
                ...node,
                config: { ...node.config, temperature: Number(e.target.value) },
              })
            }
          />
        </label>
      )}
    </>
  )
}
