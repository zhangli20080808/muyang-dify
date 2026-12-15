'use client'
import { type ReactNode } from 'react'
import type { WorkspaceSummary } from '@zhiliu/contracts'
import { ThemeToggle } from '../theme-toggle'
import { Brand } from '../brand'
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetTrigger } from '../ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import {
  GraduationCap,
  NotebookPen,
  BookOpen,
  ChevronRight,
  LayoutGrid,
  Layers,
  Library,
  LogOut,
  Menu,
} from 'lucide-react'
import './workspace.css'

export type ShellSection = 'apps' | 'knowledge' | 'models'
type ShellUser = { name: string; email: string }

export function WorkspaceShell({
  spaces,
  workspaceId,
  user,
  active,
  title,
  onWorkspaceChange,
  logout,
  children,
}: {
  spaces: WorkspaceSummary[]
  workspaceId: string
  user: ShellUser
  active: ShellSection
  title: ReactNode
  onWorkspaceChange: (id: string) => void
  logout: () => void
  children: ReactNode
}) {
  const role = spaces.find((s) => s.id === workspaceId)?.role
  const items = [
    { key: 'apps', href: '/', icon: LayoutGrid, label: '应用工作台' },
    { key: 'models', href: `/w/${workspaceId}/models`, icon: Layers, label: '模型服务' },
    { key: 'knowledge', href: `/w/${workspaceId}/knowledge`, icon: Library, label: '知识库' },

    { key: 'development', href: '/development', icon: BookOpen, label: '开发记录' },
    { key: 'learn', href: '/learn', icon: GraduationCap, label: '全栈学习' },
    { key: 'notes', href: '/learn#notes', icon: NotebookPen, label: '我的笔记' },
  ].filter(
    (item) =>
      workspaceId ||
      item.key === 'apps' ||
      item.key === 'development' ||
      item.key === 'learn' ||
      item.key === 'notes',
  )
  const navigation = (
    <>
      <Brand />
      <div className="space-picker">
        <span className="sidebar-caption">工作空间</span>
        <Select value={workspaceId} onValueChange={onWorkspaceChange}>
          <SelectTrigger aria-label="工作空间" className="mt-2 bg-card">
            <SelectValue placeholder="选择工作空间" />
          </SelectTrigger>
          <SelectContent>
            {spaces.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <span className="sidebar-caption">构建</span>
      <nav aria-label="主导航">
        {items.map(({ key, href, icon: Icon, label }) => {
          const current = active === key
          return (
            <div key={key}>
              {key === 'development' && <div className="sidebar-caption mt-6 mb-2">学习与参考</div>}
              <Button
                variant={current ? 'secondary' : 'ghost'}
                className={`w-full justify-start${current ? ' nav-active' : ''}`}
                asChild
              >
                <a href={href} aria-current={current ? 'page' : undefined}>
                  <Icon />
                  {label}
                </a>
              </Button>
            </div>
          )
        })}
      </nav>
      <div className="sidebar-help">
        <Layers size={18} />
        <strong>本周练习 · 知识问答</strong>
        <p>上传一份制度文档，试着让回答带上原文行号。</p>
        <a href="/learn#03-09">
          打开练习 <ChevronRight size={13} />
        </a>
      </div>
      <div className="account">
        <span className="account-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-xs">{user.name}</strong>
          <span className="block truncate text-[11px] text-muted-foreground">{user.email}</span>
        </div>
        <Button variant="ghost" size="icon" aria-label="退出登录" onClick={logout}>
          <LogOut />
        </Button>
      </div>
    </>
  )
  return (
    <div className="shell">
      <aside className="workspace-sidebar">{navigation}</aside>
      <div className="workspace-main">
        <div className="workspace-topbar">
          <div className="flex items-center gap-3">
            <Sheet>
              <SheetTrigger asChild>
                <Button className="mobile-nav" variant="ghost" size="icon" aria-label="打开导航">
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="workspace-mobile-sidebar">
                <SheetTitle className="sr-only">工作空间导航</SheetTitle>
                <SheetDescription className="sr-only">选择工作空间或查看开发记录</SheetDescription>
                {navigation}
              </SheetContent>
            </Sheet>
            <span>工作空间</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-normal">
              {role === 'viewer' ? '只读成员' : '工作流工作空间'}
            </Badge>
            <ThemeToggle />
          </div>
        </div>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}
