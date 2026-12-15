import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { Textarea } from '../../ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../ui/dialog'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '../../ui/alert-dialog'
import { LoaderCircle } from 'lucide-react'

import type { useAppActions } from './use-app-actions'

export function AppDialogs({ appActions }: { appActions: ReturnType<typeof useAppActions> }) {
  const {
    editTarget,
    setEditTarget,
    title,
    setTitle,
    description,
    setDescription,
    busy,
    error,
    pendingArchive,
    setPendingArchive,
    restoreFocus,
    submit,
    toggleArchived,
  } = appActions
  const isCreating = editTarget === 'new'
  return (
    <>
      <Dialog
        open={!!editTarget}
        onOpenChange={(open) => {
          if (!open && !busy) setEditTarget(null)
        }}
      >
        <DialogContent onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>{isCreating ? '创建工作流应用' : '修改应用资料'}</DialogTitle>
            <DialogDescription>为你的应用命名，稍后可在画布中配置节点和流程。</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-5">
            <label className="block text-sm">
              应用名称
              <Input
                autoFocus
                required
                maxLength={60}
                value={title}
                placeholder="例如：我的 AI 助手"
                className="mt-2"
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              应用描述 <span className="text-muted-foreground">（可选）</span>
              <Textarea
                maxLength={500}
                value={description}
                placeholder="这个应用可以帮你完成什么？"
                className="mt-2"
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <div className="text-right text-xs text-muted-foreground">{description.length}/500</div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setEditTarget(null)}
              >
                取消
              </Button>
              <Button disabled={busy || !title.trim()}>
                {busy && <LoaderCircle className="animate-spin" />}
                {busy ? '保存中…' : isCreating ? '创建并进入编辑器' : '保存修改'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!pendingArchive}
        onOpenChange={(open) => {
          if (!open && !busy) setPendingArchive(null)
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>归档“{pendingArchive?.name}”？</AlertDialogTitle>
            <AlertDialogDescription>
              归档后应用将进入已归档列表，流程数据会保留，之后可以恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault()
                if (pendingArchive) void toggleArchived(pendingArchive)
              }}
            >
              {busy ? '正在归档…' : '确认归档'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
