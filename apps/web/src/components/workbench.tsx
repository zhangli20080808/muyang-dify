'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { WorkspaceSummary } from '@zhiliu/contracts'
import { request, response } from '../lib/api'
import './workspace.css'
import { ThemeToggle } from './theme-toggle'
import { Brand } from './brand'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Badge } from './ui/badge'
import { Card, CardContent } from './ui/card'
import { Skeleton } from './ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './ui/dialog'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from './ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetTrigger } from './ui/sheet'
import {
  LayoutGrid,
  BookOpen,
  Search,
  Plus,
  Workflow,
  MoreHorizontal,
  Archive,
  Pencil,
  RotateCcw,
  ArrowUpRight,
  LogOut,
  Menu,
  Layers,
  ChevronRight,
  LoaderCircle,
} from 'lucide-react'

export type AppInfo = {
  id: string
  name: string
  description: string
  archivedAt: string | null
  updatedAt: string
}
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
  const [toArchive, setToArchive] = useState<AppInfo | null>(null),
    [notice, setNotice] = useState(''),
    [space, setSpace] = useState(''),
    [search, setSearch] = useState(''),
    [archived, setArchived] = useState(false),
    [rows, setRows] = useState<AppInfo[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [dialog, setDialog] = useState<'new' | AppInfo | null>(null),
    [title, setTitle] = useState(''),
    [description, setDescription] = useState('')
  const w = space || spaces[0]?.id,
    role = spaces.find((s) => s.id === w)?.role,
    write = ['owner', 'admin', 'editor'].includes(role ?? '')
  const createButton = useRef<HTMLButtonElement | null>(null)
  const menuButtons = useRef<Record<string, HTMLButtonElement | null>>({})
  const returnFocus = useRef<HTMLElement | null>(null)
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    ;(returnFocus.current?.isConnected ? returnFocus.current : createButton.current)?.focus()
  }
  const root = `/workspaces/${w}/apps`
  async function load(next?: string) {
    if (!w) return
    setLoading(true)
    setError('')
    try {
      const r = await response<AppInfo[]>(
        root +
          `?archived=${archived}&search=${encodeURIComponent(search)}${next ? '&cursor=' + encodeURIComponent(next) : ''}`,
      )
      setRows((old) => (next ? [...old, ...r.data] : r.data))
      setCursor(r.page?.nextCursor ?? null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    setRows([])
    setCursor(null)
    void load()
  }, [w, search, archived])
  function open(item: 'new' | AppInfo) {
    returnFocus.current = item === 'new' ? createButton.current : menuButtons.current[item.id]
    setDialog(item)
    setTitle(item === 'new' ? '' : item.name)
    setDescription(item === 'new' ? '' : item.description)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const item = await request<AppInfo>(
        dialog === 'new' ? root : root + '/' + (dialog as AppInfo).id,
        {
          method: dialog === 'new' ? 'POST' : 'PATCH',
          body: JSON.stringify({
            name: title.trim(),
            description,
            ...(dialog === 'new' ? { type: 'workflow' } : {}),
          }),
        },
      )
      if (dialog === 'new') window.location.assign(`/w/${w}/apps/${item.id}/workflow`)
      else {
        setDialog(null)
        await load()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function archive(item: AppInfo) {
    setBusy(true)
    try {
      await request(root + '/' + item.id + (item.archivedAt ? '/restore' : ''), {
        method: item.archivedAt ? 'POST' : 'DELETE',
      })
      setToArchive(null)
      setNotice(item.archivedAt ? '应用已恢复' : '应用已归档')
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const navigation = (
    <>
      <Brand />
      <div className="space-picker">
        <span className="sidebar-caption">工作空间</span>
        <Select value={w ?? ''} onValueChange={setSpace}>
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
        {w && <Button variant="ghost" className="w-full justify-start" asChild><a href={`/w/${w}/models`}><Layers/>模型服务</a></Button>}
        <Button variant="secondary" className="nav-active w-full justify-start">
          <LayoutGrid />
          应用工作台
        </Button>
        <Button variant="ghost" className="w-full justify-start" asChild>
          <a href="/development">
            <BookOpen />
            开发记录
          </a>
        </Button>
      </nav>
      <div className="sidebar-help">
        <Layers size={18} />
        <strong>从一个工作流开始</strong>
        <p>连接模型、数据和业务，让想法成为可运行的应用。</p>
        <a href="/development#startup">
          查看使用指引 <ChevronRight size={13} />
        </a>
      </div>
      <div className="account">
        <span className="account-avatar">{name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-xs">{name}</strong>
          <span className="block truncate text-[11px] text-muted-foreground">{email}</span>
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
            <strong>应用工作台</strong>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-normal">
              {role === 'viewer' ? '只读成员' : '工作流工作空间'}
            </Badge>
            <ThemeToggle />
          </div>
        </div>
        <main className="content">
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
          <div className="app-toolbar">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={!archived ? 'secondary' : 'ghost'}
                onClick={() => setArchived(false)}
              >
                全部应用
              </Button>
              <Button
                size="sm"
                variant={archived ? 'secondary' : 'ghost'}
                onClick={() => setArchived(true)}
              >
                <Archive />
                已归档
              </Button>
            </div>
            <div className="app-search">
              <Search size={15} />
              <Input
                aria-label="搜索应用"
                placeholder="搜索应用名称…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          {error && (
            <div role="alert" className="error mb-5 flex items-center justify-between gap-3">
              {error}
              <Button size="sm" variant="outline" onClick={() => load()}>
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
                  <Card className="app-card group" key={item.id}>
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
                              <DropdownMenuItem
                                disabled={!!item.archivedAt}
                                onSelect={() => open(item)}
                              >
                                <Pencil />
                                修改资料
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() =>
                                  item.archivedAt
                                    ? void archive(item)
                                    : ((returnFocus.current = menuButtons.current[item.id]),
                                      setToArchive(item))
                                }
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
                      {!item.archivedAt && <nav className="my-3 flex gap-4 text-xs"><a href={`/w/${w}/apps/${item.id}/publish`}>发布与 API</a><a href={`/w/${w}/apps/${item.id}/use`}>使用应用 ↗</a></nav>}
                      <div className="app-card-bottom">
                        <Badge variant="secondary" className="font-normal text-[10px]">
                          工作流{item.archivedAt ? ' · 已归档' : ''}
                        </Badge>
                        <time dateTime={item.updatedAt}>
                          更新于 {new Date(item.updatedAt).toLocaleDateString()}
                        </time>
                      </div>
                    </CardContent>
                  </Card>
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
                {search
                  ? '试试其他名称，或清空搜索条件。'
                  : '从简单的流程开始，让模型为你的业务工作。'}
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
              onClick={() => load(cursor)}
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
        </main>
      </div>
      <Dialog
        open={!!dialog}
        onOpenChange={(v) => {
          if (!v && !busy) setDialog(null)
        }}
      >
        <DialogContent onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>{dialog === 'new' ? '创建工作流应用' : '修改应用资料'}</DialogTitle>
            <DialogDescription>为你的应用命名，稍后可在画布中配置节点和流程。</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-5">
            <label className="block text-sm">
              应用名称
              <Input
                autoFocus
                required
                maxLength={60}
                value={title}
                placeholder="例如：我的 AI 助手"
                className="mt-2"
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              应用描述 <span className="text-muted-foreground">（可选）</span>
              <Textarea
                maxLength={500}
                value={description}
                placeholder="这个应用可以帮你完成什么？"
                className="mt-2"
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <div className="text-right text-xs text-muted-foreground">{description.length}/500</div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setDialog(null)}
              >
                取消
              </Button>
              <Button disabled={busy || !title.trim()}>
                {busy && <LoaderCircle className="animate-spin" />}
                {busy ? '保存中…' : dialog === 'new' ? '创建并进入编辑器' : '保存修改'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!toArchive}
        onOpenChange={(v) => {
          if (!v && !busy) setToArchive(null)
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>归档“{toArchive?.name}”？</AlertDialogTitle>
            <AlertDialogDescription>
              归档后应用将进入已归档列表，流程数据会保留，之后可以恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault()
                if (toArchive) void archive(toArchive)
              }}
            >
              {busy ? '正在归档…' : '确认归档'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {notice && (
        <div role="status" className="operation-notice">
          {notice}
          <Button variant="ghost" size="sm" onClick={() => setNotice('')}>
            关闭
          </Button>
        </div>
      )}
    </div>
  )
}
