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
  app,
  workspaceId,
  canEdit,
  appActions,
}: {
  /** 要展示的应用 */
  app: AppInfo
  /** 当前工作区 ID，用于拼站内链接 */
  workspaceId: string
  /** 当前角色是否有编辑权限：只读时隐藏操作菜单 */
  canEdit: boolean
  /** 写操作集合，由 useAppActions 统一提供 */
  appActions: ReturnType<typeof useAppActions>
}) {
  const { busy, menuButtonRefs, openEditor, toggleArchived, requestArchiveConfirm } = appActions
  return (
    <Card className="app-card group">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <span className="app-icon">
            <Workflow size={21} />
          </span>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  ref={(el) => {
                    menuButtonRefs.current[app.id] = el
                  }}
                  aria-label={`操作 ${app.name}`}
                  disabled={busy}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={!!app.archivedAt} onSelect={() => openEditor(app)}>
                  <Pencil />
                  修改资料
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    app.archivedAt ? void toggleArchived(app) : requestArchiveConfirm(app)
                  }
                >
                  {app.archivedAt ? <RotateCcw /> : <Archive />}
                  {app.archivedAt ? '恢复应用' : '归档应用'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <h2>
          <a href={`/w/${workspaceId}/apps/${app.id}/workflow`}>
            {app.name}
            <ArrowUpRight size={15} />
          </a>
        </h2>
        <p>{app.description || '连接节点与模型，开始构建你的工作流。'}</p>
        {!app.archivedAt && (
          <nav className="my-3 flex gap-4 text-xs">
            <a href={`/w/${workspaceId}/apps/${app.id}/publish`}>发布与 API</a>
            {app.publishedReleaseId && (
              <a
                className="font-semibold text-primary"
                href={`/w/${workspaceId}/apps/${app.id}/use`}
              >
                使用应用 ↗
              </a>
            )}
          </nav>
        )}
        <div className="app-card-bottom">
          <Badge variant="secondary" className="font-normal text-[10px]">
            {app.archivedAt ? '已归档' : app.publishedReleaseId ? '已发布' : '草稿'}
          </Badge>
          <time dateTime={app.updatedAt}>
            更新于 {new Date(app.updatedAt).toLocaleDateString()}
          </time>
        </div>
      </CardContent>
    </Card>
  )
}
