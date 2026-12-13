'use client'
import { TooltipProvider } from '../ui/tooltip'
import { Button } from '../ui/button'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '../ui/sheet'
import { ListTree, Settings2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type ReactFlowInstance } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import '../workspace/workspace.css'
import './editor.css'
import { useWorkflowDraft } from './draft/use-workflow-draft'
import { WorkflowCanvas } from './canvas/workflow-canvas'
import { NodeLibrary } from './canvas/node-library'
import { EditorInspector } from './inspector/editor-inspector'
import { EditorToolbar } from './controls/editor-toolbar'
import { EditorConfirmations } from './controls/editor-confirmations'
import { EditorSaveError } from './controls/editor-save-error'

export default function Editor({ workspaceId, appId }: { workspaceId: string; appId: string }) {
  const [tab, setTab] = useState('config')
  const [mobilePanel, setMobilePanel] = useState<'library' | 'inspector' | null>(null)
  const [narrow, setNarrow] = useState(false)
  const [confirmBack, setConfirmBack] = useState(false)
  const [selectedEdge, setSelectedEdge] = useState('')
  const [selected, setSelected] = useState('')
  const [confirmReload, setConfirmReload] = useState(false)
  const [flow, setFlow] = useState<ReactFlowInstance | null>(null)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 850px)')
    const sync = () => setNarrow(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  const backButton = useRef<HTMLButtonElement | null>(null)
  const reloadButton = useRef<HTMLButtonElement | null>(null)
  const draft = useWorkflowDraft(workspaceId, appId)
  const { definition, error, edit, write, status, revision, issues, rememberPosition } = draft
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

  const openInspector = () => setMobilePanel('inspector')
  const library = (
    <NodeLibrary
      {...{
        flow,
        definition,
        write,
        edit,
        setSelected,
        setSelectedEdge,
        selectedEdge,
        setTab,
        openInspector,
      }}
    />
  )
  const inspector = (
    <EditorInspector
      {...{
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
      }}
    />
  )
  return (
    <TooltipProvider delayDuration={350}>
      <div className="editor-shell">
        <EditorConfirmations
          {...{
            draft,
            confirmReload,
            setConfirmReload,
            confirmBack,
            setConfirmBack,
            reloadButton,
            backButton,
          }}
        />
        <Sheet
          open={narrow && mobilePanel !== null}
          onOpenChange={(v) => {
            if (!v) setMobilePanel(null)
          }}
        >
          <SheetContent
            side={mobilePanel === 'library' ? 'left' : 'right'}
            className="editor-sheet"
          >
            <SheetTitle className="sr-only">
              {mobilePanel === 'library' ? '流程节点' : '工作流配置与调试'}
            </SheetTitle>
            <SheetDescription className="sr-only">
              添加节点、编辑参数或测试运行工作流
            </SheetDescription>
            {mobilePanel === 'library' ? library : inspector}
          </SheetContent>
        </Sheet>

        <EditorToolbar
          {...{ draft, workspaceId, appId, backButton }}
          back={() =>
            draft.hasUnsavedChanges() ? setConfirmBack(true) : window.location.assign('/')
          }
          validate={async () => {
            if (await draft.validate()) {
              setTab('config')
              openInspector()
            }
          }}
          openRun={() => {
            setTab('run')
            openInspector()
          }}
        />
        <div className="editor-mobile-tools">
          <Button variant="outline" size="sm" onClick={() => setMobilePanel('library')}>
            <ListTree />
            节点库
          </Button>
          <span>工作流画布</span>
          <Button variant="outline" size="sm" onClick={() => setMobilePanel('inspector')}>
            <Settings2 />
            配置
          </Button>
        </div>
        <EditorSaveError
          draft={draft}
          reloadButton={reloadButton}
          confirmReload={() => setConfirmReload(true)}
        />
        <div className="editor-body">
          {!narrow && library}
          <WorkflowCanvas
            {...{
              definition,
              selected,
              selectedEdge,
              write,
              setFlow,
              setSelectedEdge,
              edit,
              rememberPosition,
            }}
            selectNode={(id) => {
              setSelected(id)
              setTab('config')
              if (narrow) openInspector()
            }}
          />
          {!narrow && inspector}
        </div>
      </div>
    </TooltipProvider>
  )
}
