'use client'
import { useEffect, useState } from 'react'
import { request } from '../../lib/api'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { NativeSelect } from '../ui/native-select'
import {
  declaredOutputs,
  upstream,
  type Definition,
  type Reference,
  type WorkflowNode,
} from '@zhiliu/workflow-schema'
export default function Panel({
  node,
  definition,
  change,
  readonly,
  workspaceId,
}: {
  node: WorkflowNode
  definition: Definition
  change: (node: WorkflowNode) => void
  workspaceId: string
  readonly: boolean
}) {
  const [catalog, setCatalog] = useState<{
    models: string[]
    legacyConfigured?: boolean
    connections: {
      connectionId: string
      connectionName: string
      apiProtocol?: string
      model: string
    }[]
  } | null>(null)
  const [catalogError, setCatalogError] = useState('')
  const [catalogReload, setCatalogReload] = useState(0)
  useEffect(() => {
    let active = true
    request<typeof catalog>(`/workspaces/${workspaceId}/models`)
      .then((r) => {
        if (active) {
          setCatalog(r)
          setCatalogError('')
        }
      })
      .catch(() => {
        if (active) setCatalogError('模型目录加载失败，请点击刷新模型目录重试')
      })
    return () => {
      active = false
    }
  }, [workspaceId, catalogReload])
  const options = definition.nodes
    .filter((n) => upstream(definition, node.id).has(n.id))
    .flatMap((n) =>
      declaredOutputs(n).map((o) => ({
        ref: { nodeId: n.id, field: o.name },
        label: `${n.label} · ${o.name} (${o.type})`,
        type: o.type,
      })),
    )
  function refSelect(ref: Reference | null, set: (ref: Reference | null) => void) {
    return (
      <NativeSelect
        aria-label="上游变量"
        value={ref ? JSON.stringify({ nodeId: ref.nodeId, field: ref.field }) : ''}
        onChange={(e) => set(e.target.value ? JSON.parse(e.target.value) : null)}
      >
        <option value="">请选择上游变量</option>
        {options.map((o) => (
          <option key={JSON.stringify(o.ref)} value={JSON.stringify(o.ref)}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    )
  }
  function field(label: string, value: string, update: (value: string) => void, area = false) {
    return (
      <label>
        {label}
        {area ? (
          <Textarea value={value} onChange={(e) => update(e.target.value)} />
        ) : (
          <Input value={value} onChange={(e) => update(e.target.value)} />
        )}
      </label>
    )
  }
  return (
    <fieldset disabled={readonly} className="node-fields">
      <legend>节点配置</legend>
      {field('节点名称', node.label, (label) => change({ ...node, label }))}
      <small>ID：{node.id}</small>
      {node.kind === 'start' && (
        <>
          <h3>输入字段</h3>
          {node.config.inputs.map((input, i) => (
            <div className="field-row" key={i}>
              <Input
                aria-label="输入名称"
                value={input.name}
                onChange={(e) =>
                  change({
                    ...node,
                    config: {
                      inputs: node.config.inputs.map((v, j) =>
                        j === i ? { ...v, name: e.target.value } : v,
                      ),
                    },
                  })
                }
              />
              <NativeSelect
                aria-label="输入类型"
                value={input.type}
                onChange={(e) =>
                  change({
                    ...node,
                    config: {
                      inputs: node.config.inputs.map((v, j) =>
                        j === i ? { ...v, type: e.target.value as typeof v.type } : v,
                      ),
                    },
                  })
                }
              >
                {['text', 'number', 'boolean'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </NativeSelect>
              <label>
                <Input
                  type="checkbox"
                  checked={input.required}
                  onChange={(e) =>
                    change({
                      ...node,
                      config: {
                        inputs: node.config.inputs.map((v, j) =>
                          j === i ? { ...v, required: e.target.checked } : v,
                        ),
                      },
                    })
                  }
                />
                必填
              </label>
              <Button
                variant="outline"
                className="quiet"
                onClick={() =>
                  change({
                    ...node,
                    config: { inputs: node.config.inputs.filter((_, j) => j !== i) },
                  })
                }
              >
                删除
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="quiet"
            onClick={() =>
              change({
                ...node,
                config: {
                  inputs: [
                    ...node.config.inputs,
                    {
                      name: 'input_' + (node.config.inputs.length + 1),
                      type: 'text',
                      required: false,
                    },
                  ],
                },
              })
            }
          >
            ＋ 输入字段
          </Button>
        </>
      )}
      {node.kind === 'llm' && (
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
                  (c) =>
                    c.connectionId === node.config.connectionId && c.model === node.config.model,
                ) &&
                (node.config.connectionId || !catalog?.models.includes(node.config.model)) && (
                  <option
                    value={JSON.stringify([node.config.connectionId ?? '', node.config.model])}
                  >
                    当前配置：{node.config.model}（目录不可用）
                  </option>
                )}
              {(catalog?.legacyConfigured === false ? [] : catalog?.models)?.map((model) => (
                <option key={'legacy:' + model} value={JSON.stringify(['', model])}>
                  服务端配置 · {model}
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
          <a
            className="text-xs text-primary"
            href={`/w/${workspaceId}/models`}
            target="_blank"
            rel="noreferrer"
          >
            管理模型服务 ↗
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
      )}
      {node.kind === 'http' && (
        <>
          {field('URL（本期不发送请求）', node.config.url, (url) =>
            change({ ...node, config: { ...node.config, url } }),
          )}
          <label>
            方法
            <NativeSelect
              value={node.config.method}
              onChange={(e) =>
                change({
                  ...node,
                  config: { ...node.config, method: e.target.value as typeof node.config.method },
                })
              }
            >
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </NativeSelect>
          </label>
          <h3>请求头</h3>
          {Object.entries(node.config.headers).map(([key, value], i) => (
            <div className="field-row" key={i}>
              <Input
                aria-label="请求头名称"
                value={key}
                onChange={(e) => {
                  const entries = Object.entries(node.config.headers)
                  entries[i] = [e.target.value, value]
                  change({
                    ...node,
                    config: { ...node.config, headers: Object.fromEntries(entries) },
                  })
                }}
              />
              <Input
                aria-label="请求头值"
                value={value}
                onChange={(e) =>
                  change({
                    ...node,
                    config: {
                      ...node.config,
                      headers: { ...node.config.headers, [key]: e.target.value },
                    },
                  })
                }
              />
              <Button
                variant="outline"
                className="quiet"
                onClick={() => {
                  const headers = { ...node.config.headers }
                  delete headers[key]
                  change({ ...node, config: { ...node.config, headers } })
                }}
              >
                删除
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="quiet"
            onClick={() =>
              change({
                ...node,
                config: {
                  ...node.config,
                  headers: {
                    ...node.config.headers,
                    ['Header-' + Object.keys(node.config.headers).length]: '',
                  },
                },
              })
            }
          >
            ＋ 请求头
          </Button>
          {field(
            '请求体',
            node.config.body,
            (body) => change({ ...node, config: { ...node.config, body } }),
            true,
          )}
          <small>请勿在流程中填写模型密钥或敏感凭据。</small>
        </>
      )}
      {node.kind === 'knowledge' && (
        <>
          {field('知识库标识（资源尚未接入）', node.config.knowledgeBaseId, (knowledgeBaseId) =>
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
      )}
      {node.kind === 'condition' && (
        <>
          <label>
            比较变量
            {refSelect(node.config.ref, (ref) => {
              const type = options.find((o) => JSON.stringify(o.ref) === JSON.stringify(ref))?.type
              change({
                ...node,
                config: {
                  ...node.config,
                  ref,
                  value: type === 'number' ? 0 : type === 'boolean' ? false : '',
                },
              })
            })}
          </label>
          <label>
            比较运算
            <NativeSelect
              value={node.config.operator}
              onChange={(e) =>
                change({
                  ...node,
                  config: {
                    ...node.config,
                    operator: e.target.value as typeof node.config.operator,
                  },
                })
              }
            >
              {['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains'].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </NativeSelect>
          </label>
          <label>
            比较值
            {typeof node.config.value === 'boolean' ? (
              <NativeSelect
                value={String(node.config.value)}
                onChange={(e) =>
                  change({ ...node, config: { ...node.config, value: e.target.value === 'true' } })
                }
              >
                <option>true</option>
                <option>false</option>
              </NativeSelect>
            ) : (
              <Input
                type={typeof node.config.value === 'number' ? 'number' : 'text'}
                value={String(node.config.value)}
                onChange={(e) =>
                  change({
                    ...node,
                    config: {
                      ...node.config,
                      value:
                        typeof node.config.value === 'number'
                          ? Number(e.target.value)
                          : e.target.value,
                    },
                  })
                }
              />
            )}
          </label>
          <small>画布右侧分别提供 true / false 出口。</small>
        </>
      )}
      {node.kind === 'end' && (
        <>
          <h3>最终输出映射</h3>
          {node.config.outputs.map((output, i) => (
            <div className="output-row" key={i}>
              <Input
                aria-label="输出名称"
                value={output.name}
                onChange={(e) =>
                  change({
                    ...node,
                    config: {
                      outputs: node.config.outputs.map((v, j) =>
                        j === i ? { ...v, name: e.target.value } : v,
                      ),
                    },
                  })
                }
              />
              <NativeSelect
                aria-label="输出类型"
                value={output.type}
                onChange={(e) =>
                  change({
                    ...node,
                    config: {
                      outputs: node.config.outputs.map((v, j) =>
                        j === i ? { ...v, type: e.target.value as typeof v.type } : v,
                      ),
                    },
                  })
                }
              >
                {['text', 'number', 'boolean'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </NativeSelect>
              {refSelect(output.ref, (ref) =>
                change({
                  ...node,
                  config: {
                    outputs: node.config.outputs.map((v, j) => (j === i ? { ...v, ref } : v)),
                  },
                }),
              )}
              <Button
                variant="outline"
                className="quiet"
                onClick={() =>
                  change({
                    ...node,
                    config: { outputs: node.config.outputs.filter((_, j) => j !== i) },
                  })
                }
              >
                删除输出
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="quiet"
            onClick={() =>
              change({
                ...node,
                config: {
                  outputs: [
                    ...node.config.outputs,
                    { name: 'output_' + (node.config.outputs.length + 1), type: 'text', ref: null },
                  ],
                },
              })
            }
          >
            ＋ 输出字段
          </Button>
        </>
      )}
      <h3>可用上游变量</h3>
      {options.length ? (
        options.map((o) => (
          <div className="variable" key={JSON.stringify(o.ref)}>
            <code>{`{{${o.ref.nodeId}.${o.ref.field}}}`}</code>
            <small>{o.label}</small>
          </div>
        ))
      ) : (
        <p>连接上游节点后可查看声明的输出。</p>
      )}
    </fieldset>
  )
}
