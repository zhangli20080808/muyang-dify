'use client'
import { useState } from 'react'
import type { WorkspaceSummary } from '@zhiliu/contracts'
import { WorkspaceShell } from '../workspace/workspace-shell'
import { Button } from '../ui/button'
import { Card, CardContent } from '../ui/card'
import { Skeleton } from '../ui/skeleton'
import { Plus, Workflow, MessagesSquare, BookMarked, Wrench, ArrowUpRight } from 'lucide-react'

import '../workspace/workspace.css'
import { useAppList } from './list/use-app-list'
import { useAppActions } from './management/use-app-actions'
import { AppCard } from './list/app-card'
import { AppDialogs } from './management/app-dialogs'
import { AppFilters } from './list/app-filters'
export default function Workbench({
  spaces,
  name,
  email,
  logout,
}: {
  spaces: WorkspaceSummary[]
  name: string
  email: string
  logout: () => void
}) {
  const [space, setSpace] = useState('')
  const workspaceId = space || spaces[0]?.id
  const role = spaces.find((s) => s.id === workspaceId)?.role
  const canEdit = ['owner', 'admin', 'editor'].includes(role ?? '')
  const list = useAppList(workspaceId)
  const { search, setSearch, archived, setArchived, rows, cursor, loading, load } = list
  const appActions = useAppActions(workspaceId ?? '')
  const { busy, createButton, openEditor } = appActions
  const error = appActions.error || list.error
  return (
    <WorkspaceShell
      spaces={spaces}
      workspaceId={workspaceId ?? ''}
      user={{ name, email }}
      active="apps"
      title="应用工作台"
      onWorkspaceChange={setSpace}
      logout={logout}
    >
      <header className="workbench-heading">
        <div>
          <h1>应用工作台</h1>
          <p>选择模板开始，连接模型后即可测试和发布。</p>
        </div>
        <Button ref={createButton} disabled={!canEdit || busy} onClick={() => openEditor('new')}>
          <Plus />
          创建应用
        </Button>
      </header>

      {canEdit && (
        <section className="starters" aria-label="从模板创建">
          {[
            { key: 'chat', name: 'AI 对话', desc: '多轮追问 · 流式回答', icon: MessagesSquare },
            { key: 'knowledge', name: '知识库问答', desc: '检索文档 · 核对引用', icon: BookMarked },
            { key: 'tool', name: '图书查询工具', desc: '书号识别 · 只读库存', icon: Wrench },
          ].map((template) => (
            <Button
              variant="ghost"
              size="auto"
              className="justify-start [&>span>svg]:size-5"
              key={template.key}
              disabled={busy}
              onClick={() => openEditor('new', template)}
            >
              <span>
                <template.icon size={21} />
              </span>
              <div>
                <strong>{template.name}</strong>
                <p>{template.desc}</p>
              </div>
              <ArrowUpRight size={16} />
            </Button>
          ))}
        </section>
      )}
      <AppFilters
        archived={archived}
        setArchived={setArchived}
        search={search}
        setSearch={setSearch}
      />
      {error && (
        <div role="alert" className="error mb-5 flex items-center justify-between gap-3">
          {error}
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => load(undefined, true)}
          >
            重试
          </Button>
        </div>
      )}
      {!canEdit && workspaceId && (
        <p className="mb-5 text-xs text-muted-foreground">
          当前空间为只读权限，可以查看应用与流程。
        </p>
      )}
      <div className="app-grid">
        {loading && !rows.length
          ? Array.from({ length: 3 }, (_, i) => (
              <Card key={i}>
                <CardContent className="space-y-5 p-5">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-3 w-1/2" />
                </CardContent>
              </Card>
            ))
          : rows.map((app) => (
              <AppCard
                key={app.id}
                app={app}
                workspaceId={workspaceId ?? ''}
                canEdit={canEdit}
                appActions={appActions}
              />
            ))}
      </div>
      {!loading && !rows.length && !error && (
        <section className="app-empty">
          <span className="empty-icon">
            <Workflow size={30} />
          </span>
          <h2>
            {search ? '没有找到匹配的应用' : archived ? '暂无归档应用' : '创建你的第一个工作流'}
          </h2>
          <p>
            {search ? '试试其他名称，或清空搜索条件。' : '从简单的流程开始，让模型为你的业务工作。'}
          </p>
          {canEdit && !archived && !search && (
            <Button onClick={() => openEditor('new')}>
              <Plus />
              创建工作流应用
            </Button>
          )}
        </section>
      )}
      {cursor && (
        <Button
          variant="outline"
          className="mt-6"
          disabled={loading}
          onClick={() => load(cursor, true)}
        >
          {loading ? '加载中…' : '加载更多'}
        </Button>
      )}
      {!workspaceId && (
        <div role="status" className="app-empty">
          正在读取工作空间，请稍候。
        </div>
      )}
      <footer className="workbench-footer">
        <Workflow size={13} />
        织流 AI · 从想法到应用
      </footer>
      <AppDialogs appActions={appActions} />
    </WorkspaceShell>
  )
}
