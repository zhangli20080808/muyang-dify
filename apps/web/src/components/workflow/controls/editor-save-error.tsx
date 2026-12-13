import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { useState } from 'react'
import type { useWorkflowDraft } from '../draft/use-workflow-draft'

export function EditorSaveError({
  draft,
  reloadButton,
  confirmReload,
}: {
  draft: ReturnType<typeof useWorkflowDraft>
  reloadButton: React.RefObject<HTMLButtonElement | null>
  confirmReload: () => void
}) {
  const { error, status, save, download, signInAgain } = draft
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  if (!error) return null
  return (
    <div role="alert" className="editor-error">
      {error}
      {status === '保存失败' && <Button onClick={save}>重试</Button>}
      {status === '版本冲突' && (
        <>
          <Button onClick={download}>下载本地流程 JSON</Button>
          <Button ref={reloadButton} onClick={confirmReload}>
            加载远端版本
          </Button>
        </>
      )}
      {status === '需要重新登录' && (
        <>
          <Button onClick={download}>下载本地流程</Button>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (await signInAgain(loginEmail, loginPassword)) setLoginPassword('')
            }}
          >
            <Input
              aria-label="重新登录邮箱"
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="邮箱"
            />
            <Input
              aria-label="重新登录密码"
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="密码"
            />
            <Button>重新登录并保存</Button>
          </form>
        </>
      )}
    </div>
  )
}
