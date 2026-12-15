import { toast } from 'sonner'
import type { StoreApi } from 'zustand/vanilla'
import type { Definition, Issue } from '@zhiliu/workflow-schema'
import type { EditorState } from '../store/editor-store'
import type { AppInfo } from '../../../lib/app-info'
import { ApiError, request, response, saveAccessToken } from '../../../lib/api'
import { SaveQueue } from './state'

type Draft = { definition: Definition; revision: number; schemaVersion: number }
export function createDraftSession(
  workspaceId: string,
  appId: string,
  store: StoreApi<EditorState>,
  resetHistory: () => void,
) {
  const root = `/workspaces/${workspaceId}/apps/${appId}`
  const url = root + '/workflow/draft'
  const { getState: read, setState: patch } = store
  let etag = '',
    savedSnapshot = '',
    canWrite = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let notification: string | number | undefined
  let queue: SaveQueue<Definition> | undefined
  function install(draft: Draft, tag: string) {
    etag = tag
    savedSnapshot = JSON.stringify(draft.definition)
    resetHistory()
    patch({
      definition: draft.definition,
      revision: draft.revision,
      canUndo: false,
      canRedo: false,
      status: '已保存',
      issues: null,
      error: '',
      selected: '',
      selectedEdge: '',
    })
  }
  function hasUnsavedChanges() {
    const { definition } = read()
    return !!definition && JSON.stringify(definition) !== savedSnapshot
  }
  function start() {
    // 以队列实例标记当前挂载周期。旧请求即使较晚返回，也不能覆盖新会话。
    const activeQueue = new SaveQueue<Definition>(
      async (snapshot) => {
        if (queue !== activeQueue) return
        patch({ status: '保存中' })
        const result = await response<Draft>(url, {
          method: 'PUT',
          headers: { 'If-Match': etag },
          body: JSON.stringify({ schemaVersion: 1, definition: snapshot }),
        })
        if (queue !== activeQueue) return
        etag = result.headers.get('etag')!
        savedSnapshot = JSON.stringify(snapshot)
        const dirty = hasUnsavedChanges()
        patch({ status: dirty ? '未保存' : '已保存', error: '', revision: result.data.revision })
        if (notification !== undefined && !dirty) {
          toast.success('工作流已保存', { id: notification })
          notification = undefined
        }
      },
      (error) => {
        if (queue !== activeQueue) return
        patch({
          status:
            error instanceof ApiError && error.status === 412
              ? '版本冲突'
              : error instanceof ApiError && error.status === 401
                ? '需要重新登录'
                : '保存失败',
          error: (error as Error).message,
        })
        toast.error('保存失败：' + (error as Error).message, {
          id: notification ?? 'workflow-save-error',
        })
        notification = undefined
      },
    )
    queue = activeQueue
    Promise.all([
      request<AppInfo>(root),
      request<{ role: string }>(`/workspaces/${workspaceId}`),
      response<Draft>(url),
    ])
      .then(([app, workspace, draft]) => {
        if (queue !== activeQueue) return
        canWrite = ['owner', 'admin', 'editor'].includes(workspace.role) && !app.archivedAt
        patch({ app, canEdit: canWrite })
        install(draft.data, draft.headers.get('etag')!)
      })
      .catch((error) => {
        if (queue === activeQueue) patch({ error: error.message })
      })
    function beforeUnload(event: BeforeUnloadEvent) {
      if (hasUnsavedChanges()) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      activeQueue.paused = true
      if (queue !== activeQueue) return
      queue = undefined
      clearTimeout(timer)
      if (notification !== undefined) toast.dismiss(notification)
      notification = undefined
    }
  }
  function scheduleSave() {
    clearTimeout(timer)
    if (!queue || queue.paused) return
    // 已撤销回服务器版本且没有在途请求时，无需再创建一次修订。
    patch({ status: '未保存' })
    timer = setTimeout(() => {
      if (queue && !queue.running && !queue.paused && !hasUnsavedChanges()) {
        patch({ status: '已保存' })
        if (notification !== undefined) {
          toast.success('工作流已保存', { id: notification })
          notification = undefined
        }
        return
      }
      const { definition } = read()
      if (queue && !queue.paused && definition) queue.enqueue(structuredClone(definition))
    }, 1000)
  }
  function save() {
    const { definition, canEdit, status } = read()
    if (!queue || !definition || !canEdit || notification !== undefined || status === '保存中')
      return
    clearTimeout(timer)
    if (queue.paused && status !== '保存失败') {
      toast.error(status === '版本冲突' ? '请先处理版本冲突' : '请先重新登录')
      return
    }
    notification = toast.loading('正在保存工作流…')
    if (queue.paused) {
      queue.latest = structuredClone(definition)
      queue.retry()
    } else queue.enqueue(structuredClone(definition))
  }
  async function validate() {
    const { definition, isValidating } = read()
    if (!definition || isValidating) return
    const activeQueue = queue
    patch({ isValidating: true })
    const pending = toast.loading('正在校验工作流…')
    try {
      const result = await request<{ issues: Issue[] }>(root + '/workflow/validate', {
        method: 'POST',
        body: JSON.stringify(definition),
      })
      if (!activeQueue || queue !== activeQueue) {
        toast.dismiss(pending)
        return
      }
      if (read().definition !== definition) {
        toast.info('工作流已改变，请重新校验', { id: pending })
        return
      }
      if (result.issues.length)
        toast.warning(`校验发现 ${result.issues.length} 个问题，请查看详情`, { id: pending })
      else toast.success('工作流校验通过', { id: pending })
      patch({ issues: result.issues, ...(!queue.paused ? { error: '' } : {}) })
      return true
    } catch (error) {
      if (queue !== activeQueue) {
        toast.dismiss(pending)
        return
      }
      if (!queue?.paused) patch({ error: (error as Error).message })
      toast.error((error as Error).message, { id: pending })
    } finally {
      if (queue === activeQueue) patch({ isValidating: false })
    }
  }
  async function reload() {
    if (!queue || read().reloading || queue.running) return
    const activeQueue = queue
    clearTimeout(timer)
    patch({ reloading: true, canEdit: false })
    try {
      const result = await response<Draft>(url)
      if (queue !== activeQueue) return
      install(result.data, result.headers.get('etag')!)
      queue.latest = undefined
      queue.paused = false
      toast.success('已加载远端版本')
      return true
    } catch (error) {
      if (queue !== activeQueue) return
      patch({ error: (error as Error).message })
      toast.error((error as Error).message)
    } finally {
      if (queue === activeQueue) patch({ reloading: false, canEdit: canWrite })
    }
  }
  async function signInAgain(email: string, password: string) {
    if (!queue || read().isSigningIn) return
    const activeQueue = queue
    patch({ isSigningIn: true })
    try {
      const result = await request<{ accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      if (queue !== activeQueue) return
      saveAccessToken(result.accessToken)
      toast.success('登录成功，正在恢复保存')
      notification = toast.loading('正在保存工作流…')
      patch({ status: '未保存', error: '' })
      queue.latest = structuredClone(read().definition!)
      queue.retry()
      return true
    } catch (error) {
      if (queue !== activeQueue) return
      patch({ error: (error as Error).message })
      toast.error((error as Error).message)
    } finally {
      if (queue === activeQueue) patch({ isSigningIn: false })
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ schemaVersion: 1, definition: read().definition }, null, 2)], {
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

  return { start, scheduleSave, save, validate, reload, signInAgain, download, hasUnsavedChanges }
}
