import type { ReactNode } from 'react'

export function EndpointCard({
  api,
  status,
  children,
}: {
  api: { method: string; path: string; title: string; auth: string }
  status: number
  children: ReactNode
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-md px-2 py-1 font-mono text-xs font-bold ${api.method === 'GET' ? 'bg-teal-500/10 text-[var(--docs-success)]' : 'bg-accent text-accent-foreground'}`}
        >
          {api.method}
        </span>
        <code>{api.path}</code>
        <span className="ml-auto rounded-md bg-muted px-2 py-1 font-mono text-xs">{status}</span>
      </div>
      <div className="my-3 text-sm">
        <strong>{api.title}</strong>
        <span className="ml-3 text-muted-foreground">{api.auth}</span>
      </div>
      {children}
    </div>
  )
}
