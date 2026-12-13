import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../ui/tabs'
import { Play, Settings2, MousePointer2 } from 'lucide-react'
import { NodeIcon } from '../../node-icon'
import RunPanel from '../execution/run-panel'
import { type ReactFlowInstance } from '@xyflow/react'
import { labels, type Definition, type Issue } from '@zhiliu/workflow-schema'
import Panel from './panel'

export function EditorInspector({
  flow,
  definition,
  write,
  edit,
  tab,
  setTab,
  selected,
  setSelected,
  workspaceId,
  appId,
  revision,
  status,
  issues,
}: {
  flow: ReactFlowInstance | null
  definition: Definition
  write: boolean
  edit: (next: Definition, remember?: boolean) => void
  setSelected: (value: string) => void
  setTab: (value: string) => void
  tab: string
  selected: string
  workspaceId: string
  appId: string
  revision: number
  status: string
  issues: Issue[] | null
}) {
  const node = definition.nodes.find((n) => n.id === selected)
  return (
    <div className="node-inspector">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="inspector-tabs">
          <TabsTrigger value="config">
            <Settings2 size={14} />
            节点配置
          </TabsTrigger>
          <TabsTrigger value="run">
            <Play size={14} />
            测试运行
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="config"
          forceMount
          className="inspector-content data-[state=inactive]:hidden"
        >
          {node ? (
            <>
              <div className="inspector-heading">
                <NodeIcon kind={node.kind} />
                <h2>{labels[node.kind]}</h2>
              </div>
              <Panel
                key={node.id}
                node={node}
                definition={definition}
                workspaceId={workspaceId}
                readonly={!write}
                change={(updated) =>
                  edit({
                    ...definition,
                    nodes: definition.nodes.map((n) => (n.id === updated.id ? updated : n)),
                  })
                }
              />
              {write && node.kind !== 'start' && node.kind !== 'end' && (
                <Button
                  variant="outline"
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
                    toast.success('已删除节点及关联连线')
                  }}
                >
                  删除节点
                </Button>
              )}
            </>
          ) : (
            <>
              <div className="inspector-empty">
                <span>
                  <MousePointer2 size={25} />
                </span>
                <h2>配置你的工作流</h2>
                <p>选择画布上的节点，设置参数和变量。拖动端口连接节点。</p>
                <p>切换到「测试运行」查看真实模型输出与执行记录。</p>
              </div>
            </>
          )}
          {issues && (
            <section className="validation">
              <h3>校验结果</h3>
              {!issues.some((i) => i.level === 'error') && (
                <p className="ok">配置校验通过；资源可用性尚未验证。</p>
              )}
              {issues.map((i, index) => (
                <Button
                  className={i.level === 'error' ? 'error' : 'quiet'}
                  key={index}
                  onClick={() => {
                    const target =
                      i.nodeId ?? definition.edges.find((e) => e.id === i.edgeId)?.source
                    if (target) {
                      setSelected(target)
                      setTab('config')
                      void flow?.fitView({ nodes: [{ id: target }], maxZoom: 1, duration: 250 })
                    }
                  }}
                >
                  {i.message.replace(
                    '模型资源尚未接入，未验证实际可用性',
                    '模型可用性未在配置校验中验证，请通过测试运行确认',
                  )}
                  {i.path && <small>{i.path}</small>}
                </Button>
              ))}
            </section>
          )}
        </TabsContent>
        <TabsContent
          value="run"
          forceMount
          className="inspector-content data-[state=inactive]:hidden"
        >
          {' '}
          <RunPanel
            workspaceId={workspaceId}
            appId={appId}
            definition={definition}
            revision={revision}
            saved={status === '已保存'}
            write={write}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
