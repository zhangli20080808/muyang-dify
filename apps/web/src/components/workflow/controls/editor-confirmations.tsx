import { Button } from '../../ui/button'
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
import { useEditor, useEditorActions } from '../store/editor-provider'

export function EditorConfirmations({
  confirmReload,
  setConfirmReload,
  confirmBack,
  setConfirmBack,
  reloadButton,
  backButton,
}: {
  confirmReload: boolean
  setConfirmReload: (value: boolean) => void
  confirmBack: boolean
  setConfirmBack: (value: boolean) => void
  reloadButton: React.RefObject<HTMLButtonElement | null>
  backButton: React.RefObject<HTMLButtonElement | null>
}) {
  const reloading = useEditor((state) => state.reloading)
  const { reload, download } = useEditorActions()
  return (
    <>
      <AlertDialog
        open={confirmReload}
        onOpenChange={(v) => {
          if (!reloading) setConfirmReload(v)
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            reloadButton.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>确认加载远端版本</AlertDialogTitle>
            <AlertDialogDescription>
              这会替换当前本地编辑。请先下载本地流程 JSON，确认后再继续。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Button variant="outline" disabled={reloading} onClick={download}>
            下载本地流程 JSON
          </Button>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reloading}>保留本地编辑</AlertDialogCancel>
            <AlertDialogAction
              disabled={reloading}
              onClick={(e) => {
                e.preventDefault()
                void reload().then((loaded) => {
                  if (loaded) setConfirmReload(false)
                })
              }}
            >
              {reloading ? '加载中…' : '确认加载远端'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmBack} onOpenChange={setConfirmBack}>
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            backButton.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>还有未保存的编辑</AlertDialogTitle>
            <AlertDialogDescription>
              离开后会丢失未保存的内容。你可以返回编辑器继续保存，或先下载本地流程。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Button variant="outline" onClick={download}>
            下载本地流程 JSON
          </Button>
          <AlertDialogFooter>
            <AlertDialogCancel>继续编辑</AlertDialogCancel>
            <AlertDialogAction onClick={() => window.location.assign('/')}>
              确认离开
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
