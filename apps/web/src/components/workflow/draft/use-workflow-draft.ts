import { toast } from 'sonner'
import { useEffect, useRef, useState } from 'react'
import { type Definition, type Issue } from '@zhiliu/workflow-schema'
import { ApiError, request, response, saveAccessToken } from '../../../lib/api'
import { History, SaveQueue } from './state'
import { useEditorShortcuts } from './use-editor-shortcuts'
import type { AppInfo } from '../../../lib/app-info'

type Draft = { definition: Definition; schemaVersion: number; revision: number; updatedAt: string }

export function useWorkflowDraft(workspaceId: string, appId: string) {
  const root = `/workspaces/${workspaceId}/apps/${appId}`
  const [definition, setDefinition] = useState<Definition | null>(null)
  const [app, setApp] = useState<AppInfo | null>(null)
  const [role, setRole] = useState('viewer')
  const [status, setStatus] = useState('已保存')
  const [error, setError] = useState('')
  const [reloading, setReloading] = useState(false)
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const saveNotice = useRef<string | number | undefined>(undefined)
  const current = useRef<Definition | null>(null)
  const saved = useRef('')
  const etag = useRef('')
  const history = useRef(new History())
  const queue = useRef<SaveQueue<Definition> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const writable = useRef(false)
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
    let active = true
    const saveQueue = new SaveQueue<Definition>(
      async (snapshot) => {
        if (active) setStatus('保存中')
        const result = await response<Draft>(root + '/workflow/draft', {
          method: 'PUT',
          headers: { 'If-Match': etag.current },
          body: JSON.stringify({ schemaVersion: 1, definition: snapshot }),
        })
        if (!active) return
        etag.current = result.headers.get('etag')!
        saved.current = JSON.stringify(snapshot)
        if (active) {
          setStatus(JSON.stringify(current.current) === saved.current ? '已保存' : '未保存')
          setError('')
          if (
            saveNotice.current !== undefined &&
            JSON.stringify(current.current) === saved.current
          ) {
            toast.success('工作流已保存', { id: saveNotice.current })
            saveNotice.current = undefined
          }
        }
      },
      (e) => {
        if (active) {
          setStatus(
            e instanceof ApiError && e.status === 412
              ? '版本冲突'
              : e instanceof ApiError && e.status === 401
                ? '需要重新登录'
                : '保存失败',
          )
          setError((e as Error).message)
          toast.error('保存失败：' + (e as Error).message, {
            id: saveNotice.current ?? 'workflow-save-error',
          })
          saveNotice.current = undefined
        }
      },
    )
    queue.current = saveQueue
    Promise.all([
      request<AppInfo>(root),
      request<{ role: string }>(`/workspaces/${workspaceId}`),
      response<Draft>(root + '/workflow/draft'),
    ])
      .then(([a, s, d]) => {
        if (active) {
          setApp(a)
          setRole(s.role)
          install(d.data, d.headers.get('etag')!)
        }
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    const leave = (e: BeforeUnloadEvent) => {
      if (current.current && JSON.stringify(current.current) !== saved.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', leave)
    return () => {
      active = false
      clearTimeout(timer.current)
      if (saveNotice.current !== undefined) toast.dismiss(saveNotice.current)
      saveQueue.paused = true
      window.removeEventListener('beforeunload', leave)
    }
  }, [root, workspaceId])
  function save() {
    clearTimeout(timer.current)
    if (!current.current || !writable.current) return
    if (queue.current?.paused && status !== '保存失败') {
      toast.error(status === '版本冲突' ? '请先处理版本冲突' : '请先重新登录')
      return
    }
    saveNotice.current = toast.loading('正在保存工作流…', { id: saveNotice.current })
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
    if (next) {
      edit(next, false)
      toast.success(redo ? '已重做' : '已撤销')
    } else toast.info(redo ? '没有可重做的操作' : '没有可撤销的操作')
  }
  useEditorShortcuts(save, moveHistory)
  function hasUnsavedChanges() {
    return current.current !== null && JSON.stringify(current.current) !== saved.current
  }
  function rememberPosition(before: Definition) {
    history.current.push(before)
    if (current.current) setDefinition({ ...current.current })
  }
  async function validate() {
    try {
      const result = await request<{ issues: Issue[] }>(root + '/workflow/validate', {
        method: 'POST',
        body: JSON.stringify(current.current),
      })
      if (result.issues.length) toast.warning(`校验发现 ${result.issues.length} 个问题，请查看详情`)
      else toast.success('工作流校验通过')
      setIssues(result.issues)
      return true
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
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
      toast.success('已加载远端版本')
      return true
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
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
    toast.success('已发起本地流程下载')
  }

  async function signInAgain(loginEmail: string, loginPassword: string) {
    try {
      const result = await request<{ accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      })
      saveAccessToken(result.accessToken)
      toast.success('登录成功，正在恢复保存')
      saveNotice.current = toast.loading('正在保存工作流…')
      setStatus('未保存')
      setError('')
      queue.current!.latest = structuredClone(current.current!)
      queue.current!.retry()
      return true
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message)
    }
  }
  return {
    definition,
    app,
    write,
    status,
    error,
    reloading,
    issues,
    revision: Number(etag.current.replaceAll('"', '')),
    canUndo: history.current.past.length > 0,
    canRedo: history.current.future.length > 0,
    edit,
    save,
    moveHistory,
    validate,
    reload,
    download,
    signInAgain,
    hasUnsavedChanges,
    rememberPosition,
  }
}
