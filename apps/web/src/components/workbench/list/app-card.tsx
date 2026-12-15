import { Button } from '../../ui/button'
import { Badge } from '../../ui/badge'
import { Card, CardContent } from '../../ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu'
import { Workflow, MoreHorizontal, Archive, Pencil, RotateCcw, ArrowUpRight } from 'lucide-react'

import type { AppInfo } from '../../../lib/app-info'
import type { useAppActions } from '../management/use-app-actions'

export function AppCard({
  item,
  w,
  write,
  actions,
}: {
  item: AppInfo
  w: string
  write: boolean
  actions: ReturnType<typeof useAppActions>
}) {
  const { busy, menuButtons, open, archive, requestArchive } = actions
  return (
    <Card className="app-card group">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <span className="app-icon">
            <Workflow size={21} />
          </span>
          {write && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  ref={(el) => {
                    menuButtons.current[item.id] = el
                  }}
                  aria-label={`操作 ${item.name}`}
                  disabled={busy}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={!!item.archivedAt} onSelect={() => open(item)}>
                  <Pencil />
                  修改资料
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => (item.archivedAt ? void archive(item) : requestArchive(item))}
                >
                  {item.archivedAt ? <RotateCcw /> : <Archive />}
                  {item.archivedAt ? '恢复应用' : '归档应用'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <h2>
          <a href={`/w/${w}/apps/${item.id}/workflow`}>
            {item.name}
            <ArrowUpRight size={15} />
          </a>
        </h2>
        <p>{item.description || '连接节点与模型，开始构建你的工作流。'}</p>
        {!item.archivedAt && (
          <nav className="my-3 flex gap-4 text-xs">
            <a href={`/w/${w}/apps/${item.id}/publish`}>发布与 API</a>
            {item.publishedReleaseId && (
              <a className="font-semibold text-primary" href={`/w/${w}/apps/${item.id}/use`}>
                使用应用 ↗
              </a>
            )}
          </nav>
        )}
        <div className="app-card-bottom">
          <Badge variant="secondary" className="font-normal text-[10px]">
            {item.archivedAt ? '已归档' : item.publishedReleaseId ? '已发布' : '草稿'}
          </Badge>
          <time dateTime={item.updatedAt}>
            更新于 {new Date(item.updatedAt).toLocaleDateString()}
          </time>
        </div>
      </CardContent>
    </Card>
  )
}
