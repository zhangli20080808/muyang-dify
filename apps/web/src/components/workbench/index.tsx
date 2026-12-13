'use client'
import { useState } from 'react'
import type { WorkspaceSummary } from '@zhiliu/contracts'
import { WorkspaceShell } from '../workspace/workspace-shell'
import { Button } from '../ui/button'
import { Card, CardContent } from '../ui/card'
import { Skeleton } from '../ui/skeleton'
import { Plus, Workflow } from 'lucide-react'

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
  const w = space || spaces[0]?.id
  const role = spaces.find((s) => s.id === w)?.role
  const write = ['owner', 'admin', 'editor'].includes(role ?? '')
  const list = useAppList(w)
  const { search, setSearch, archived, setArchived, rows, cursor, loading, load } = list
  const actions = useAppActions(w ?? '', load)
  const { busy, createButton, open } = actions
  const error = actions.error || list.error
  return (
    <WorkspaceShell
      spaces={spaces}
      workspaceId={w ?? ''}
      user={{ name, email }}
      active="apps"
      title="应用工作台"
      onWorkspaceChange={setSpace}
      logout={logout}
    >
      <header className="workbench-heading">
        <div>
          <span className="eyebrow">YOUR AI WORKSPACE</span>
          <h1>应用工作台</h1>
          <p>将灵感连接成工作流，构建属于你的 AI 应用。</p>
        </div>
        <Button ref={createButton} disabled={!write || busy} onClick={() => open('new')}>
          <Plus />
          创建应用
        </Button>
      </header>
      <div className="workbench-banner">
        <div className="banner-icon">
          <Workflow size={25} />
        </div>
        <div>
          <h2>让每个想法，都有一条实现路径。</h2>
          <p>从「开始 → 大模型 → 结束」出发，编排、测试并持续完善。</p>
        </div>
        <span className="banner-decoration" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </div>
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
      {!write && w && (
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
          : rows.map((item) => (
              <AppCard key={item.id} item={item} w={w ?? ''} write={write} actions={actions} />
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
          {write && !archived && !search && (
            <Button onClick={() => open('new')}>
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
      {!w && (
        <div role="status" className="app-empty">
          正在读取工作空间，请稍候。
        </div>
      )}
      <footer className="workbench-footer">
        <Workflow size={13} />
        织流 AI · 从想法到应用
      </footer>
      <AppDialogs actions={actions} />
    </WorkspaceShell>
  )
}
