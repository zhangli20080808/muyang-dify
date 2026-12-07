'use client'
import RunPanel from './run-panel'
import { useEffect, useRef, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type NodeProps,
  type Node,
  type ReactFlowInstance,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  createNode,
  labels,
  type Definition,
  type NodeKind,
  type WorkflowNode,
  type Issue,
} from '@zhiliu/workflow-schema'
import { ApiError, request, response, saveAccessToken } from '../../lib/api'
import { History, SaveQueue } from './state'
import Panel from './panel'
import type { AppInfo } from '../workbench'
import '../workspace.css'
import './editor.css'
type Draft = { definition: Definition; schemaVersion: number; revision: number; updatedAt: string }
function FlowNode({ data, isConnectable }: NodeProps<Node<{ node: WorkflowNode }>>) {
  const n = data.node
  return (
    <div className={`workflow-node kind-${n.kind}`}>
      {n.kind !== 'start' && (
        <Handle id="in" type="target" position={Position.Left} isConnectable={isConnectable} />
      )}
      <small>{labels[n.kind]}</small>
      <strong>{n.label}</strong>
      <span>
        {n.kind === 'llm'
          ? n.config.model || '模型待配置'
          : n.kind === 'knowledge'
            ? n.config.knowledgeBaseId || '知识库待配置'
            : n.kind === 'condition'
              ? 'true / false'
              : n.kind === 'http'
                ? n.config.method
                : n.kind === 'start'
                  ? `${n.config.inputs.length} 个输入`
                  : `${n.config.outputs.length} 个输出`}
      </span>
      {n.kind === 'condition' ? (
        <>
          <Handle
            id="true"
            type="source"
            position={Position.Right}
            style={{ top: '35%' }}
            isConnectable={isConnectable}
          />
          <Handle
            id="false"
            type="source"
            position={Position.Right}
            style={{ top: '75%' }}
            isConnectable={isConnectable}
          />
          <small>true ↑ / false ↓</small>
        </>
      ) : (
        n.kind !== 'end' && (
          <Handle id="out" type="source" position={Position.Right} isConnectable={isConnectable} />
        )
      )}
    </div>
  )
}
const nodeTypes = { workflow: FlowNode }
export default function Editor({ workspaceId, appId }: { workspaceId: string; appId: string }) {
  const root = `/workspaces/${workspaceId}/apps/${appId}`
  const [definition, setDefinition] = useState<Definition | null>(null),
    [app, setApp] = useState<AppInfo | null>(null),
    [role, setRole] = useState('viewer'),
    [selectedEdge, setSelectedEdge] = useState(''),
    [selected, setSelected] = useState(''),
    [status, setStatus] = useState('已保存'),
    [error, setError] = useState(''),
    [confirmReload, setConfirmReload] = useState(false),
    [reloading, setReloading] = useState(false),
    [loginEmail, setLoginEmail] = useState(''),
    [loginPassword, setLoginPassword] = useState(''),
    [issues, setIssues] = useState<Issue[] | null>(null),
    [flow, setFlow] = useState<ReactFlowInstance | null>(null)
  const current = useRef<Definition | null>(null),
    saved = useRef(''),
    etag = useRef(''),
    history = useRef(new History()),
    queue = useRef<SaveQueue<Definition> | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    dragBase = useRef<Definition | null>(null),
    writable = useRef(false),
    mounted = useRef(true)
  const write = ['owner', 'admin', 'editor'].includes(role) && !app?.archivedAt && !reloading
  writable.current = write
  function install(d: Draft, tag: string) {
    current.current = d.definition
    saved.current = JSON.stringify(d.definition)
    etag.current = tag
    setDefinition(d.definition)
    history.current = new History()
    setStatus('已保存')
    setError('')
    setIssues(null)
  }
  useEffect(() => {
    mounted.current = true
    queue.current = new SaveQueue(
      async (snapshot) => {
        if (mounted.current) setStatus('保存中')
        const result = await response<Draft>(root + '/workflow/draft', {
          method: 'PUT',
          headers: { 'If-Match': etag.current },
          body: JSON.stringify({ schemaVersion: 1, definition: snapshot }),
        })
        etag.current = result.headers.get('etag')!
        saved.current = JSON.stringify(snapshot)
        if (mounted.current) {
          setStatus(JSON.stringify(current.current) === saved.current ? '已保存' : '未保存')
          setError('')
        }
      },
      (e) => {
        if (mounted.current) {
          setStatus(
            e instanceof ApiError && e.status === 412
              ? '版本冲突'
              : e instanceof ApiError && e.status === 401
                ? '需要重新登录'
                : '保存失败',
          )
          setError((e as Error).message)
        }
      },
    )
    Promise.all([
      request<AppInfo>(root),
      request<{ role: string }>(`/workspaces/${workspaceId}`),
      response<Draft>(root + '/workflow/draft'),
    ])
      .then(([a, s, d]) => {
        if (mounted.current) {
          setApp(a)
          setRole(s.role)
          install(d.data, d.headers.get('etag')!)
        }
      })
      .catch((e) => setError(e.message))
    const leave = (e: BeforeUnloadEvent) => {
      if (current.current && JSON.stringify(current.current) !== saved.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', leave)
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
      if (queue.current) queue.current.paused = true
      window.removeEventListener('beforeunload', leave)
    }
  }, [root, workspaceId])
  function save() {
    clearTimeout(timer.current)
    if (!current.current || !writable.current) return
    if (queue.current?.paused) {
      if (status === '保存失败') {
        queue.current.latest = structuredClone(current.current)
        queue.current.retry()
      }
      return
    }
    queue.current?.enqueue(structuredClone(current.current))
  }
  function edit(next: Definition, remember = true) {
    if (!write || !current.current) return
    if (remember) history.current.push(current.current)
    current.current = next
    setDefinition(next)
    setIssues(null)
    if (!queue.current?.paused) setStatus('未保存')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (!queue.current?.paused) queue.current?.enqueue(structuredClone(current.current!))
    }, 1000)
  }
  function moveHistory(redo = false) {
    if (!current.current || !write) return
    const next = redo
      ? history.current.redo(current.current)
      : history.current.undo(current.current)
    if (next) edit(next, false)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'z' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault()
        moveHistory(e.shiftKey)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function back() {
    if (
      current.current &&
      JSON.stringify(current.current) !== saved.current &&
      !confirm('还有未保存的编辑，确定离开？')
    )
      return
    window.location.assign('/')
  }
  async function validate() {
    try {
      const result = await request<{ issues: Issue[] }>(root + '/workflow/validate', {
        method: 'POST',
        body: JSON.stringify(current.current),
      })
      setIssues(result.issues)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  async function reload() {
    if (reloading) return
    clearTimeout(timer.current)
    setReloading(true)
    try {
      const r = await response<Draft>(root + '/workflow/draft')
      install(r.data, r.headers.get('etag')!)
      queue.current!.latest = undefined
      queue.current!.paused = false
      setConfirmReload(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setReloading(false)
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ schemaVersion: 1, definition: current.current }, null, 2)], {
        type: 'application/json',
      }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = `workflow-${appId}-local.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  if (!definition)
    return (
      <main className="loading">
        <h1>正在打开工作流…</h1>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <a href="/">返回工作台 / 登录</a>
      </main>
    )
  const node = definition.nodes.find((n) => n.id === selected)
  const nodes = definition.nodes.map((n) => ({
    id: n.id,
    type: 'workflow',
    position: n.position,
    data: { node: n },
    selected: n.id === selected,
    deletable: write && n.kind !== 'start' && n.kind !== 'end',
  }))
  return (
    <div className="editor-shell">
      {confirmReload && (
        <div className="modal-backdrop">
          <section
            className="app-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reload-title"
          >
            <h2 id="reload-title">确认加载远端版本</h2>
            <p>这会替换当前本地编辑。请先下载本地流程 JSON，确认后再继续。</p>
            <button className="quiet" disabled={reloading} onClick={download}>
              下载本地流程 JSON
            </button>
            <footer>
              <button
                autoFocus
                className="quiet"
                disabled={reloading}
                onClick={() => setConfirmReload(false)}
              >
                保留本地编辑
              </button>
              <button disabled={reloading} onClick={reload}>
                {reloading ? '加载中…' : '确认加载远端'}
              </button>
            </footer>
          </section>
        </div>
      )}

      <header className="editor-header">
        <button className="quiet" onClick={back}>
          ← 工作台
        </button>
        <div>
          <strong>{app?.name}</strong>
          <small>工作流 / 草稿 · 编辑、保存与测试运行</small>
        </div>
        <span role="status" className="save-status">
          {write ? status : app?.archivedAt ? '已归档 · 只读' : '只读'}
        </span>
        <button
          className="quiet"
          onClick={() => moveHistory()}
          disabled={!write || !history.current.past.length}
        >
          撤销
        </button>
        <button
          className="quiet"
          onClick={() => moveHistory(true)}
          disabled={!write || !history.current.future.length}
        >
          重做
        </button>
        <button className="quiet" onClick={validate}>
          校验
        </button>
        <button
          onClick={save}
          disabled={!write || status === '版本冲突' || status === '需要重新登录'}
        >
          保存
        </button>
      </header>
      {error && (
        <div role="alert" className="editor-error">
          {error}
          {status === '保存失败' && <button onClick={save}>重试</button>}
          {status === '版本冲突' && (
            <>
              <button onClick={download}>下载本地流程 JSON</button>
              <button onClick={() => setConfirmReload(true)}>加载远端版本</button>
            </>
          )}
          {status === '需要重新登录' && (
            <>
              <button onClick={download}>下载本地流程</button>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  try {
                    const result = await request<{ accessToken: string }>('/auth/login', {
                      method: 'POST',
                      body: JSON.stringify({ email: loginEmail, password: loginPassword }),
                    })
                    saveAccessToken(result.accessToken)
                    setLoginPassword('')
                    setStatus('未保存')
                    setError('')
                    queue.current!.latest = structuredClone(current.current!)
                    queue.current!.retry()
                  } catch (e) {
                    setError((e as Error).message)
                  }
                }}
              >
                <input
                  aria-label="重新登录邮箱"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="邮箱"
                />
                <input
                  aria-label="重新登录密码"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="密码"
                />
                <button>重新登录并保存</button>
              </form>
            </>
          )}
        </div>
      )}
      <div className="editor-body">
        <div className="node-library">
          <h3>添加节点</h3>
          <p>连接节点，定义数据流向。</p>
          {(Object.keys(labels) as NodeKind[]).map((kind) => (
            <button
              className="quiet"
              key={kind}
              disabled={!write || kind === 'start' || kind === 'end'}
              onClick={() => {
                const position = flow?.screenToFlowPosition({
                  x: window.innerWidth / 2,
                  y: window.innerHeight / 2,
                }) ?? { x: 400, y: 300 }
                edit({
                  ...definition,
                  nodes: [
                    ...definition.nodes,
                    createNode(kind, crypto.randomUUID(), position.x, position.y),
                  ],
                })
              }}
            >
              {labels[kind]} ＋
            </button>
          ))}
          <hr />
          <h3>流程节点</h3>
          {selectedEdge && write && (
            <button
              className="quiet"
              onClick={() => {
                edit({
                  ...definition,
                  edges: definition.edges.filter((e) => e.id !== selectedEdge),
                })
                setSelectedEdge('')
              }}
            >
              删除所选连线
            </button>
          )}
          {definition.nodes.map((n) => (
            <button
              className="quiet"
              key={n.id}
              onClick={() => {
                setSelected(n.id)
                void flow?.fitView({ nodes: [{ id: n.id }], maxZoom: 1, duration: 250 })
              }}
            >
              {n.label}
            </button>
          ))}
        </div>
        <div className="flow-canvas">
          <ReactFlow
            nodes={nodes}
            edges={definition.edges.map((e) => ({
              ...e,
              selected: e.id === selectedEdge,
              label:
                e.sourceHandle === 'true' || e.sourceHandle === 'false'
                  ? e.sourceHandle
                  : undefined,
            }))}
            nodeTypes={nodeTypes}
            onInit={setFlow}
            fitView
            nodesDraggable={write}
            nodesConnectable={write}
            deleteKeyCode={write ? ['Backspace', 'Delete'] : null}
            onEdgeClick={(_, e) => setSelectedEdge(e.id)}
            onNodeClick={(_, n) => setSelected(n.id)}
            onNodeDragStart={() => {
              dragBase.current = current.current
            }}
            onNodesChange={(changes) => {
              const removed = new Set(
                changes
                  .filter((c) => c.type === 'remove')
                  .map((c) => c.id)
                  .filter(
                    (id) =>
                      !definition.nodes.some(
                        (n) => n.id === id && (n.kind === 'start' || n.kind === 'end'),
                      ),
                  ),
              )
              const positions = changes.filter((c) => c.type === 'position')
              if (!removed.size && !positions.length) return
              const next = {
                ...definition,
                nodes: definition.nodes
                  .filter((n) => !removed.has(n.id))
                  .map((n) => {
                    const c = positions.find((c) => c.id === n.id)
                    return c?.type === 'position' && c.position ? { ...n, position: c.position } : n
                  }),
                edges: definition.edges.filter(
                  (e) => !removed.has(e.source) && !removed.has(e.target),
                ),
              }
              edit(next, removed.size > 0)
            }}
            onNodeDragStop={() => {
              if (dragBase.current) {
                history.current.push(dragBase.current)
                dragBase.current = null
                setDefinition({ ...current.current! })
              }
            }}
            onEdgesChange={(changes) => {
              const ids = new Set(changes.filter((c) => c.type === 'remove').map((c) => c.id))
              if (ids.size)
                edit({ ...definition, edges: definition.edges.filter((e) => !ids.has(e.id)) })
            }}
            onConnect={(c) => {
              if (
                c.source === c.target ||
                definition.edges.some(
                  (e) =>
                    e.source === c.source &&
                    e.target === c.target &&
                    e.sourceHandle === c.sourceHandle,
                )
              )
                return
              edit({
                ...definition,
                edges: [
                  ...definition.edges,
                  {
                    id: crypto.randomUUID(),
                    source: c.source,
                    target: c.target,
                    sourceHandle: c.sourceHandle ?? 'out',
                    targetHandle: 'in',
                  },
                ],
              })
            }}
          >
            <Background gap={20} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
        <div className="node-inspector">
          {node ? (
            <>
              <h2>{labels[node.kind]}</h2>
              <Panel
                key={node.id}
                node={node}
                definition={definition}
                readonly={!write}
                change={(updated) =>
                  edit({
                    ...definition,
                    nodes: definition.nodes.map((n) => (n.id === updated.id ? updated : n)),
                  })
                }
              />
              {write && node.kind !== 'start' && node.kind !== 'end' && (
                <button
                  className="quiet"
                  onClick={() => {
                    edit({
                      ...definition,
                      nodes: definition.nodes.filter((n) => n.id !== node.id),
                      edges: definition.edges.filter(
                        (e) => e.source !== node.id && e.target !== node.id,
                      ),
                    })
                    setSelected('')
                  }}
                >
                  删除节点
                </button>
              )}
            </>
          ) : (
            <>
              <h2>配置你的工作流</h2>
              <p>选择画布上的节点，设置参数和变量。拖动端口连接节点。</p>
              <p>展开下方测试运行面板可执行已保存流程。发布功能尚未接入。</p>
            </>
          )}
          <RunPanel
            workspaceId={workspaceId}
            appId={appId}
            definition={definition}
            revision={Number(etag.current.replaceAll('"', ''))}
            saved={status === '已保存'}
            write={write}
          />
          {issues && (
            <section className="validation">
              <h3>校验结果</h3>
              {!issues.some((i) => i.level === 'error') && (
                <p className="ok">配置校验通过；资源可用性尚未验证。</p>
              )}
              {issues.map((i, index) => (
                <button
                  className={i.level === 'error' ? 'error' : 'quiet'}
                  key={index}
                  onClick={() => {
                    const target =
                      i.nodeId ?? definition.edges.find((e) => e.id === i.edgeId)?.source
                    if (target) {
                      setSelected(target)
                      void flow?.fitView({ nodes: [{ id: target }], maxZoom: 1, duration: 250 })
                    }
                  }}
                >
                  {i.message}
                  {i.path && <small>{i.path}</small>}
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
