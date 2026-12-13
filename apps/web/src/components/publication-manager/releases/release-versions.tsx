import { Card, CardContent } from '../../ui/card'
import { TabsContent } from '../../ui/tabs'
import type { usePublication } from '../use-publication-manager'

export function ReleaseVersions({
  publication,
}: {
  publication: ReturnType<typeof usePublication>
}) {
  const { releases, current } = publication
  return (
    <TabsContent value="versions" className="space-y-3">
      {!releases.length && <p>尚无发布版本。请先配置可执行流程，再发布。</p>}
      {releases.map((r) => (
        <Card key={r.id}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <strong>
                v{r.version} {r.id === current ? '· 当前使用' : ''}
              </strong>
              <p className="text-sm text-muted-foreground">
                来源 r{r.sourceRevision} · {new Date(r.createdAt).toLocaleString()}
              </p>
              <code className="break-all text-xs">{r.id}</code>
            </div>
          </CardContent>
        </Card>
      ))}
      <small>显示最近 50 个版本。历史快照不提供编辑；重新发布生成新版本。</small>
    </TabsContent>
  )
}
