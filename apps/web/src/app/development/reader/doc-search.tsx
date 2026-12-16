'use client'
import { Button } from '@/components/ui/button'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import records from '../../../generated/development.json'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '../../../components/ui/dialog'
import { Input } from '../../../components/ui/input'
import { authErrors } from '../modules/auth-api'

export type DocSearchEntry = { title: string; group: string; href: string; keywords?: string }

const catalog: DocSearchEntry[] = [
  ...records.tables.flatMap((table) => [
    {
      title: table.name,
      group: '数据表',
      href: `#database/table-${table.name}`,
      keywords: table.title + ' ' + table.description,
    },
    ...table.fields
      .filter(({ relation }) => !relation)
      .map((field) => ({
        title: `${table.name}.${field.name}`,
        group: '数据表字段',
        href: `#database/field-${table.name}.${field.name}`,
        keywords: [table.title, field.type, field.note, field.rule].join(' '),
      })),
  ]),
  ...records.apis.map((api) => ({
    title: `${api.method} ${api.path}`,
    group: 'API 接口',
    href: `#api/${encodeURIComponent(api.method + ' ' + api.path)}`,
    keywords: [api.title, api.auth, api.request, api.response].join(' '),
  })),
  ...Array.from(new Set(records.apiErrors.map(({ code }) => code)))
    .filter((code) => !authErrors.some((error) => error.code === code))
    .map((code) => {
      const matches = records.apiErrors.filter((error) => error.code === code)
      return {
        title: code,
        group: 'API 错误码',
        href: '#api/error-' + code,
        keywords: matches.map(({ status, message }) => `${status} ${message}`).join(' '),
      }
    }),
  ...authErrors.map((item) => ({
    title: `${item.status} ${item.code}`,
    group: '认证错误码',
    href: '#auth-login/error-' + item.code,
    keywords: item.title + ' ' + item.hint,
  })),
]

export function DocSearch({
  entries,
  navigate,
}: {
  entries: DocSearchEntry[]
  navigate: (href: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const resultList = useRef<HTMLDivElement>(null)
  const queryInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      setQuery('')
      setOpen((value) => !value)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  const matches = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    if (!terms.length) return entries.slice(0, 8)
    return [...entries, ...catalog]
      .filter((item) =>
        terms.every((term) => `${item.title} ${item.keywords ?? ''}`.toLowerCase().includes(term)),
      )
      .sort(
        (a, b) =>
          Number(b.title.toLowerCase().includes(query.trim().toLowerCase())) -
          Number(a.title.toLowerCase().includes(query.trim().toLowerCase())),
      )
      .slice(0, 24)
  }, [entries, query])

  function openResult(href: string) {
    setOpen(false)
    setQuery('')
    navigate(href)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value)
        if (!value) setQuery('')
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          type="button"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-sm font-medium text-foreground hover:bg-accent"
          aria-label="搜索开发文档"
        >
          <Search size={16} aria-hidden />
          <span className="hidden sm:inline">搜索文档</span>
          <kbd className="hidden rounded bg-muted px-1.5 text-xs text-muted-foreground md:inline">
            ⌘K
          </kbd>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[min(94vw,620px)] max-w-none overflow-hidden rounded-xl">
        <DialogTitle>搜索开发文档</DialogTitle>
        <DialogDescription>查找模块、章节、数据表字段、API 或错误码。</DialogDescription>
        <Input
          ref={queryInput}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="搜索关键词"
          placeholder="例如 Session.tokenHash、auth/login、401"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !matches[0]) return
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              resultList.current?.querySelector('a')?.focus()
              return
            }
            if (event.key !== 'Enter') return
            event.preventDefault()
            openResult(matches[0].href)
          }}
        />
        <div
          ref={resultList}
          className="max-h-[50dvh] space-y-1 overflow-auto"
          aria-label="搜索结果"
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            const links = Array.from(event.currentTarget.querySelectorAll('a'))
            const index = links.indexOf(document.activeElement as HTMLAnchorElement)
            if (index < 0) return
            event.preventDefault()
            if (event.key === 'ArrowUp' && index === 0) queryInput.current?.focus()
            else links[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
          }}
        >
          {matches.map((item) => (
            <a
              key={item.title + item.href}
              href={item.href}
              className="flex items-center justify-between gap-2 rounded-lg border border-transparent px-3 py-2 hover:border-border hover:bg-accent focus-visible:bg-accent"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                openResult(item.href)
              }}
            >
              <span className="min-w-0">
                <strong className="block break-all text-sm">{item.title}</strong>
                <span className="text-xs text-muted-foreground">{item.group}</span>
              </span>
              <ArrowUpRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
            </a>
          ))}
          {!matches.length && (
            <p role="status" className="p-3 text-sm text-muted-foreground">
              没有匹配结果。
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
