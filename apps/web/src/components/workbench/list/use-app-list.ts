import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { response } from '../../../lib/api'
import type { AppInfo } from '../../../lib/app-info'

/**
 * 工作台应用列表 Hook
 * 功能：应用的搜索、归档筛选、分页加载、请求取消
 *
 * @param workspaceId - 工作区 ID，未定义时不会发起请求
 * @returns 列表状态 + 筛选控制 + load 方法
 */
export function useAppList(workspaceId: string | undefined) {
  /** 搜索关键字 */
  const [search, setSearch] = useState('')
  /** 是否只显示已归档的应用 */
  const [archived, setArchived] = useState(false)
  /** 当前已加载的应用列表 */
  const [rows, setRows] = useState<AppInfo[]>([])
  /** 游标分页标记，null 表示已无下一页 */
  const [cursor, setCursor] = useState<string | null>(null)
  /** 最近一次请求的错误信息 */
  const [error, setError] = useState('')
  /** 是否正在加载（初次渲染且有 workspaceId 时立即进入 loading） */
  const [loading, setLoading] = useState(!!workspaceId)
  /** 用于取消上一次请求的控制器引用 */
  const pending = useRef<AbortController | null>(null)
  /** 拼接基础路径，workspaceId 变化时会触发 useEffect 重新加载 */
  const root = `/workspaces/${workspaceId}/apps`

  /**
   * 加载应用列表
   * @param next - 分页游标；传入时为加载更多，省略时为重置刷新
   * @param notify - 是否通过 toast 提示用户（手动刷新时传 true，自动加载时传 false）
   */
  async function load(next?: string, notify = false) {
    if (!workspaceId) return
    // 取消上一次未完成的请求，避免快速切换筛选条件时产生竞态
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ archived: String(archived), search })
      if (next) query.set('cursor', next)
      const result = await response<AppInfo[]>(root + '?' + query, { signal: controller.signal })
      // 如果本次请求已被取消，丢弃结果
      if (controller.signal.aborted) return
      // next 有值 → 追加到已有列表；否则 → 整体替换
      setRows((old) => (next ? [...old, ...result.data] : result.data))
      setCursor(result.page?.nextCursor ?? null)
      if (notify) toast.success(next ? '已加载更多应用' : '应用列表已刷新')
    } catch (e) {
      // 取消产生的异常静默忽略
      if (controller.signal.aborted) return
      const message = (e as Error).message
      setError(message)
      toast.error(message)
    } finally {
      // 只有非取消场景才关闭 loading
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  // 触发条件：workspaceId / 搜索词 / 归档筛选 任一变化时
  // 先清空旧数据，再发起新请求；卸载时取消 pending 请求
  useEffect(() => {
    setRows([])
    setCursor(null)
    void load()
    return () => pending.current?.abort()
  }, [root, search, archived])

  return {
    search,
    setSearch, // 搜索关键字控制
    archived,
    setArchived, // 归档筛选控制
    rows, // 当前应用列表
    cursor, // 分页游标（为 null 时可判定 hasMore=false）
    error, // 错误信息
    loading, // 加载状态
    load, // 手动刷新 / 加载更多
  }
}
