import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { NativeSelect } from '../../../ui/native-select'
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
  const { catalog, catalogError, setCatalogReload } = useModelCatalog(workspaceId)
  return (
    <>
      <label>
        模型选择
        <NativeSelect
          aria-label="模型选择"
          value={JSON.stringify([node.config.connectionId ?? '', node.config.model])}
          onChange={(e) => {
            const [connectionId, model] = JSON.parse(e.target.value)
            const { connectionId: old, ...config } = node.config
            change({
              ...node,
              config: { ...config, model, ...(connectionId ? { connectionId } : {}) },
            })
          }}
        >
          <option value={JSON.stringify(['', ''])}>请选择模型</option>
          {node.config.model &&
            !catalog?.connections?.some(
              (c) => c.connectionId === node.config.connectionId && c.model === node.config.model,
            ) &&
            (node.config.connectionId || !catalog?.models.includes(node.config.model)) && (
              <option value={JSON.stringify([node.config.connectionId ?? '', node.config.model])}>
                当前配置：{node.config.model}（目录不可用）
              </option>
            )}
          {(catalog?.legacyConfigured === false ? [] : catalog?.models)?.map((model) => (
            <option key={'legacy:' + model} value={JSON.stringify(['', model])}>
              {catalog?.localModels?.includes(model) ? '本地 Ollama' : '服务端配置'} · {model}
            </option>
          ))}
          {catalog?.connections?.map((c) => (
            <option
              key={c.connectionId + ':' + c.model}
              value={JSON.stringify([c.connectionId, c.model])}
            >
              {c.connectionName} · {c.model}
            </option>
          ))}
        </NativeSelect>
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
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setCatalogReload((v) => v + 1)}
      >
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
        <input
          type="checkbox"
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
          Temperature：{node.config.temperature}
          <Input
            type="range"
            min="0"
            max="2"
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
