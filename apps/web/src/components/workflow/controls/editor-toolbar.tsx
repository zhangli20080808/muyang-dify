import { ThemeToggle } from '../../theme-toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip'
import { Button } from '../../ui/button'
import { ArrowLeft, Undo2, Redo2, CheckCheck, Save, Play } from 'lucide-react'
import { useEditor, useEditorActions } from '../store/editor-provider'

export function EditorToolbar({
  workspaceId,
  appId,
  back,
  backButton,
  validate,
  openRun,
}: {
  workspaceId: string
  appId: string
  back: () => void
  backButton: React.RefObject<HTMLButtonElement | null>
  validate: () => void
  openRun: () => void
}) {
  const app = useEditor((state) => state.app)
  const status = useEditor((state) => state.status)
  const canEdit = useEditor((state) => state.canEdit)
  const canUndo = useEditor((state) => state.canUndo)
  const canRedo = useEditor((state) => state.canRedo)
  const isValidating = useEditor((state) => state.isValidating)
  const { moveHistory, save } = useEditorActions()
  return (
    <header className="editor-header">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={backButton}
            aria-label="返回工作台"
            variant="outline"
            className="quiet"
            onClick={back}
          >
            <ArrowLeft size={16} />
            <span className="back-label">工作台</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>返回工作台</TooltipContent>
      </Tooltip>
      <div>
        <strong>{app?.name}</strong>
        <small>工作流 / 草稿 · 编辑、保存与测试运行</small>
      </div>
      <span role="status" className="save-status">
        <span className={status === '已保存' ? 'status-dot saved' : 'status-dot'} />
        {canEdit ? status : app?.archivedAt ? '已归档 · 只读' : '只读'}
      </span>
      <Button
        aria-label="撤销"
        title="撤销（Ctrl/Cmd+Z）"
        variant="outline"
        className="quiet"
        onClick={() => moveHistory()}
        disabled={!canEdit || !canUndo}
      >
        <Undo2 />
        <span className="toolbar-label">撤销</span>
      </Button>
      <Button
        aria-label="重做"
        title="重做（Ctrl/Cmd+Shift+Z）"
        variant="outline"
        className="quiet"
        onClick={() => moveHistory(true)}
        disabled={!canEdit || !canRedo}
      >
        <Redo2 />
        <span className="toolbar-label">重做</span>
      </Button>
      <Button
        aria-label="校验流程"
        variant="outline"
        className="quiet"
        disabled={isValidating}
        onClick={validate}
      >
        <CheckCheck />
        <span className="toolbar-label">{isValidating ? '校验中…' : '校验'}</span>
      </Button>
      <Button
        aria-label="保存流程"
        title="保存（Ctrl/Cmd+S）"
        onClick={save}
        disabled={
          !canEdit || status === '保存中' || status === '版本冲突' || status === '需要重新登录'
        }
      >
        <Save />
        <span>{status === '保存中' ? '保存中…' : '保存'}</span>
      </Button>
      <Button aria-label="测试运行" variant="secondary" onClick={openRun}>
        <Play />
        <span className="toolbar-label">测试运行</span>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={`/w/${workspaceId}/apps/${appId}/publish`}>发布与 API</a>
      </Button>
      <ThemeToggle />
    </header>
  )
}
