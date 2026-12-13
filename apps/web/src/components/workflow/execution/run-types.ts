export type Run = {
  id: string
  revision: number
  source?: 'draft' | 'published' | 'api'
  status: string
  errorCode: string | null
  output: Record<string, unknown> | null
  nodes?: {
    nodeId: string
    status: string
    errorCode?: string
    output?: Record<string, unknown>
    usage?: Record<string, unknown>
  }[]
}
export const runStatusLabels: Record<string, string> = {
  queued: '排队中',
  running: '运行中',
  succeeded: '成功',
  failed: '失败',
  cancelled: '已取消',
  skipped: '已跳过',
  streaming: '生成中',
}
