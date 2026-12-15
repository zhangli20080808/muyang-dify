import { Button } from '../../ui/button'
import { Card, CardContent } from '../../ui/card'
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
import type { Key, usePublication } from '../use-publication-manager'

export function KeyCard({
  k,
  publication,
}: {
  k: Key
  publication: ReturnType<typeof usePublication>
}) {
  const { secret, secretId, releases, busy, error, setSecret, revealKey, revokeKey, copyKey } =
    publication
  return (
    <Card key={k.id}>
      <CardContent className="space-y-2 p-5">
        <strong>{k.name}</strong>
        <p className="break-all text-sm">
          {secret && secretId === k.id ? (
            <span className="block select-all font-mono">{secret}</span>
          ) : (
            <span className="block">
              密钥前缀：{k.prefix}
              （点击查看密钥可获取新签发密钥；历史密钥可能无法恢复）
            </span>
          )}
          绑定版本：v
          {releases.find((r) => r.id === k.releaseId)?.version ?? '历史版本'} ·{' '}
          {k.rateLimitPerMinute}/分钟
        </p>
        <p className="text-sm">
          {k.revokedAt ? '已撤销' : new Date(k.expiresAt) <= new Date() ? '已过期' : '有效'} · 到期{' '}
          {new Date(k.expiresAt).toLocaleString()} · 最近创建运行{' '}
          {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : '尚无'}
        </p>
        <Button
          variant="outline"
          disabled={busy || !!k.revokedAt || new Date(k.expiresAt) <= new Date()}
          onClick={() => void revealKey(k.id)}
        >
          {busy ? '处理中…' : '查看密钥'}
        </Button>
        {error && secretId === k.id && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {secret && secretId === k.id && (
          <Button variant="outline" disabled={busy} onClick={() => void copyKey()}>
            复制密钥
          </Button>
        )}
        {secret && secretId === k.id && (
          <Button variant="ghost" onClick={() => setSecret('')}>
            隐藏密钥
          </Button>
        )}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={busy || !!k.revokedAt}>
              撤销
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>撤销「{k.name}」？</AlertDialogTitle>
              <AlertDialogDescription>
                使用这个密钥的调用会立即失败，操作不能恢复。需要继续使用时只能新建密钥。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => void revokeKey(k.id)}>
                撤销密钥
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}
