import { toast } from 'sonner'
import { Button } from '../../ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../ui/tabs'
import { Play, Settings2, MousePointer2 } from 'lucide-react'
import { NodeIcon } from '../../node-icon'
import RunPanel from '../execution/run-panel'
import { useEditor, useEditorActions } from '../store/editor-provider'
import { labels } from '@zhiliu/workflow-schema'
import Panel from './panel'

export function EditorInspector({ workspaceId, appId }: { workspaceId: string; appId: string }) {
  const { setTab, focusNode, updateNode, removeElements } = useEditorActions()
  const tab = useEditor((state) => state.tab)
  const node = useEditor((state) =>
    state.definition?.nodes.find((node) => node.id === state.selected),
  )
  const canEdit = useEditor((state) => state.canEdit)
  const issues = useEditor((state) => state.issues)
  const edges = useEditor((state) => (state.issues ? state.definition?.edges : undefined))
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
                workspaceId={workspaceId}
                readonly={!canEdit}
                change={updateNode}
              />
              {canEdit && node.kind !== 'start' && node.kind !== 'end' && (
                <Button
                  variant="outline"
                  className="quiet"
                  onClick={() => {
                    removeElements([node.id], [])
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
                    const target = i.nodeId ?? edges?.find((e) => e.id === i.edgeId)?.source
                    if (target) focusNode(target)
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
          <EditorRunPanel workspaceId={workspaceId} appId={appId} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function EditorRunPanel({ workspaceId, appId }: { workspaceId: string; appId: string }) {
  // 运行表单读取开始节点的输入，运行详情还需要按节点 ID 展示最新名称。
  const definition = useEditor((state) => state.definition!)
  const revision = useEditor((state) => state.revision)
  const isDraftSaved = useEditor((state) => state.status === '已保存')
  const canEdit = useEditor((state) => state.canEdit)
  return (
    <RunPanel
      workspaceId={workspaceId}
      appId={appId}
      definition={definition}
      revision={revision}
      isDraftSaved={isDraftSaved}
      canEdit={canEdit}
    />
  )
}
