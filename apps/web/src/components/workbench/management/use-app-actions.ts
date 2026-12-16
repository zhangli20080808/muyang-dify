import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '../../../lib/queries'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { request } from '../../../lib/api'

import type { AppInfo } from '../../../lib/app-info'

/**
 * 应用工作台的写操作集合：新建/编辑资料、归档/恢复。
 *
 * @param workspaceId - 当前工作区 ID
 */
export function useAppActions(workspaceId: string) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const saveApp = useMutation({
    mutationFn: ({ url, options }: { workspaceId: string; url: string; options: RequestInit }) =>
      request<AppInfo>(url, options),
    onSuccess: (_result, { workspaceId: changedWorkspaceId }) =>
      queryClient.invalidateQueries({ queryKey: queries.appsKey(changedWorkspaceId) }),
  })
  const root = `/workspaces/${workspaceId}/apps`
  /** 正在等待归档确认的应用，null 表示确认框关闭 */
  const [pendingArchive, setPendingArchive] = useState<AppInfo | null>(null)
  /** 资料编辑框的目标：'new' 表示新建，AppInfo 表示编辑该应用 */
  const [editTarget, setEditTarget] = useState<'new' | AppInfo | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const busy = saveApp.isPending
  const [error, setError] = useState('')
  /** 同步闸门：挡住在请求进行中重复提交（busy 是异步 state，挡不住连点） */
  const operationRef = useRef(false)
  const createButton = useRef<HTMLButtonElement | null>(null)
  /** 每张卡片菜单按钮的引用，用于关闭弹窗后把焦点还回去 */
  const menuButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const returnFocus = useRef<HTMLElement | null>(null)
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    ;(returnFocus.current?.isConnected ? returnFocus.current : createButton.current)?.focus()
  }
  const [template, setTemplate] = useState<string>()

  /** 打开新建或编辑的资料弹窗，并记住触发它的按钮 */
  function openEditor(target: 'new' | AppInfo, starter?: { key: string; name: string }) {
    setTemplate(starter?.key)
    returnFocus.current =
      target === 'new' ? createButton.current : menuButtonRefs.current[target.id]
    setError('')
    setEditTarget(target)
    setTitle(target === 'new' ? (starter?.name ?? '') : target.name)
    setDescription(target === 'new' ? '' : target.description)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!editTarget || operationRef.current) return
    operationRef.current = true

    setError('')
    const isCreating = editTarget === 'new'
    const notification = toast.loading(isCreating ? '正在创建应用…' : '正在保存应用…')
    try {
      const app = await saveApp.mutateAsync({
        workspaceId,
        url: isCreating ? root : root + '/' + editTarget.id,
        options: {
          method: isCreating ? 'POST' : 'PATCH',
          body: JSON.stringify({
            name: title.trim(),
            description,
            ...(isCreating ? { type: 'workflow', template } : {}),
          }),
        },
      })
      toast.success(isCreating ? '应用创建成功' : '应用信息已更新', { id: notification })
      if (isCreating) router.push(`/w/${workspaceId}/apps/${app.id}/workflow`)
      else {
        setEditTarget(null)
      }
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      operationRef.current = false
    }
  }

  /**
   * 归档或恢复。
   * 归档会隐藏入口，所以先走确认框；恢复是可见的正向操作，直接执行。
   */
  async function toggleArchived(app: AppInfo) {
    if (operationRef.current) return
    operationRef.current = true

    setError('')
    const isRestoring = !!app.archivedAt
    const notification = toast.loading(isRestoring ? '正在恢复应用…' : '正在归档应用…')
    try {
      await saveApp.mutateAsync({
        workspaceId,
        url: root + '/' + app.id + (isRestoring ? '/restore' : ''),
        options: {
          method: isRestoring ? 'POST' : 'DELETE',
        },
      })
      setPendingArchive(null)
      toast.success(isRestoring ? '应用已恢复' : '应用已归档', { id: notification })
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      operationRef.current = false
    }
  }

  /** 归档前先弹确认框（恢复不走这里） */
  function requestArchiveConfirm(app: AppInfo) {
    setError('')
    returnFocus.current = menuButtonRefs.current[app.id]
    setPendingArchive(app)
  }

  return {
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
    createButton,
    menuButtonRefs,
    restoreFocus,
    openEditor,
    submit,
    toggleArchived,
    requestArchiveConfirm,
  }
}
