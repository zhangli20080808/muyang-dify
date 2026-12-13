import { Button } from '../../ui/button'
import { Card, CardContent } from '../../ui/card'
import { Badge } from '../../ui/badge'
import type { usePublication } from '../use-publication-manager'

export function ReleaseStatus({ publication }: { publication: ReturnType<typeof usePublication> }) {
  const { active, revision, admin, busy, current, publish, stopPublication, refresh } = publication
  return (
    <Card className="my-6">
      <CardContent className="space-y-4 p-6">
        <Badge variant="secondary">{active ? `已发布 v${active.version}` : '未发布'}</Badge>
        <p>服务端已保存草稿：r{revision}。发布前请先在编辑器保存并确认输入输出。</p>
        {admin ? (
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={busy || !revision}
              onClick={() => {
                if (window.confirm(`将服务端已保存的草稿 r${revision} 发布？`)) void publish()
              }}
            >
              发布已保存草稿 r{revision}
            </Button>
            <Button
              variant="outline"
              disabled={busy || !current}
              onClick={() => {
                if (window.confirm('停止成员页面和所有 API Key 的新调用？已接受任务仍会继续执行。'))
                  void stopPublication()
              }}
            >
              停止发布
            </Button>
          </div>
        ) : (
          <p>当前角色可以查看和使用应用；发布和密钥管理需要 owner/admin 权限。</p>
        )}
        <Button variant="ghost" disabled={busy} onClick={() => void refresh()}>
          刷新发布状态
        </Button>
      </CardContent>
    </Card>
  )
}
