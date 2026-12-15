import { Button } from '../../ui/button'
import { Card, CardContent } from '../../ui/card'
import { Badge } from '../../ui/badge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../../ui/alert-dialog'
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
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button disabled={busy || !revision}>发布已保存草稿 r{revision}</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>发布草稿 r{revision}？</AlertDialogTitle>
                  <AlertDialogDescription>
                    发布后成员页面和 API Key 会立即调用这个版本，请确认输入输出已在编辑器中验证。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void publish()}>发布</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" disabled={busy || !current}>
                  停止发布
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>停止发布？</AlertDialogTitle>
                  <AlertDialogDescription>
                    成员页面和所有 API Key 将无法发起新调用，已接受的任务仍会继续执行。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => void stopPublication()}>
                    停止发布
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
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
