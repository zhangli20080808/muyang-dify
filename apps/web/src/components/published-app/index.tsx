'use client'
import { useState } from 'react'
import { Chat } from './chat'
import { Brand } from '../brand'
import { Button } from '../ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog'
import { usePublishedApp } from './use-published-app'
import { RunForm } from './run-form'
import { RunResult } from './run-result'
import { RunHistory } from './run-history'
export default function PublishedApp({
  workspaceId,
  appId,
}: {
  workspaceId: string
  appId: string
}) {
  const execution = usePublishedApp(workspaceId, appId)
  const { app, error, loading, busy, values, setReload } = execution
  const [form, setForm] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const chat =
    app?.inputs.length === 1 &&
    app.inputs[0].name === 'query' &&
    app.inputs[0].type === 'text' &&
    app.outputs.some((o) => o.name === 'answer' && o.type === 'text')
  if (chat && !form)
    return (
      <Chat
        root={`/workspaces/${workspaceId}/apps/${appId}`}
        execution={execution}
        form={() => setForm(true)}
      />
    )
  return (
    <main className="doc-page max-w-5xl">
      <Brand />
      {chat && (
        <Button disabled={busy} onClick={() => setForm(false)}>
          返回对话
        </Button>
      )}
      <nav className="my-5 flex flex-wrap gap-5 text-sm">
        <a href="/">← 工作台 / 登录</a>
        <a href={`/w/${workspaceId}/apps/${appId}/publish`}>发布与 API</a>
      </nav>
      <h1>{app?.name ?? '使用应用'}</h1>
      {app && (
        <p>
          {app.description} · v{app.version} · 仅工作空间成员可用
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading && <p role="status">正在加载应用…</p>}
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => {
          // 没有填过任何输入时不会有内容被清空，不必打扰用户
          if (!Object.keys(values).length) setReload((x) => x + 1)
          else setConfirmReload(true)
        }}
      >
        重新加载应用
      </Button>
      <AlertDialog open={confirmReload} onOpenChange={setConfirmReload}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>重新加载应用？</AlertDialogTitle>
            <AlertDialogDescription>
              当前填写的输入会被清空，确认需要保留的内容已经保存。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => setReload((x) => x + 1)}>重新加载</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="my-6 grid gap-5 lg:grid-cols-2">
        <RunForm execution={execution} />
        <RunResult execution={execution} />
      </div>
      <RunHistory execution={execution} />
    </main>
  )
}
