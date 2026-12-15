import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { request } from '../../../lib/api'

import type { AppInfo } from '../../../lib/app-info'

export function useAppActions(w: string, load: () => Promise<void>) {
  const router = useRouter()
  const root = `/workspaces/${w}/apps`
  const [toArchive, setToArchive] = useState<AppInfo | null>(null)
  const [dialog, setDialog] = useState<'new' | AppInfo | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const operation = useRef(false)
  const createButton = useRef<HTMLButtonElement | null>(null)
  const menuButtons = useRef<Record<string, HTMLButtonElement | null>>({})
  const returnFocus = useRef<HTMLElement | null>(null)
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    ;(returnFocus.current?.isConnected ? returnFocus.current : createButton.current)?.focus()
  }
  const [template, setTemplate] = useState<string>()
  function open(item: 'new' | AppInfo, starter?: { key: string; name: string }) {
    setTemplate(starter?.key)
    returnFocus.current = item === 'new' ? createButton.current : menuButtons.current[item.id]
    setError('')
    setDialog(item)
    setTitle(item === 'new' ? (starter?.name ?? '') : item.name)
    setDescription(item === 'new' ? '' : item.description)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!dialog || operation.current) return
    operation.current = true
    setBusy(true)
    setError('')
    const notification = toast.loading(dialog === 'new' ? '正在创建应用…' : '正在保存应用…')
    try {
      const item = await request<AppInfo>(dialog === 'new' ? root : root + '/' + dialog.id, {
        method: dialog === 'new' ? 'POST' : 'PATCH',
        body: JSON.stringify({
          name: title.trim(),
          description,
          ...(dialog === 'new' ? { type: 'workflow', template } : {}),
        }),
      })
      toast.success(dialog === 'new' ? '应用创建成功' : '应用信息已更新', { id: notification })
      if (dialog === 'new') router.push(`/w/${w}/apps/${item.id}/workflow`)
      else {
        setDialog(null)
        await load()
      }
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      operation.current = false
      setBusy(false)
    }
  }
  async function archive(item: AppInfo) {
    if (operation.current) return
    operation.current = true
    setBusy(true)
    setError('')
    const notification = toast.loading(item.archivedAt ? '正在恢复应用…' : '正在归档应用…')
    try {
      await request(root + '/' + item.id + (item.archivedAt ? '/restore' : ''), {
        method: item.archivedAt ? 'POST' : 'DELETE',
      })
      setToArchive(null)
      toast.success(item.archivedAt ? '应用已恢复' : '应用已归档', { id: notification })
      await load()
    } catch (e) {
      setError((e as Error).message)
      toast.error((e as Error).message, { id: notification })
    } finally {
      operation.current = false
      setBusy(false)
    }
  }

  function requestArchive(item: AppInfo) {
    setError('')
    returnFocus.current = menuButtons.current[item.id]
    setToArchive(item)
  }
  return {
    dialog,
    setDialog,
    title,
    setTitle,
    description,
    setDescription,
    busy,
    error,
    toArchive,
    setToArchive,
    createButton,
    menuButtons,
    restoreFocus,
    open,
    submit,
    archive,
    requestArchive,
  }
}
