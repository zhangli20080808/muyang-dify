import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Download } from 'lucide-react'
import { ArticleHeading } from '../reader/record-article'

export function LearningSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <ArticleHeading id={id}>{title}</ArticleHeading>
      <p className="text-muted-foreground">{description}</p>
      {children}
    </section>
  )
}

export function LearningCallout({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <div className="flex gap-3 rounded-xl border border-border bg-card p-4">
      <span className="mt-0.5 shrink-0 text-primary">{icon}</span>
      <div className="min-w-0">
        <strong>{title}</strong>
        <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{children}</div>
      </div>
    </div>
  )
}

export function OpenApiDownload({ href }: { href: string }) {
  return (
    <a className="inline-flex items-center gap-2 text-sm font-medium" href={href} download>
      <Download size={16} aria-hidden /> 下载 OpenAPI
    </a>
  )
}

export function RelatedLearning({
  previous,
  next,
}: {
  previous?: { href: string; title: string }
  next?: { href: string; title: string }
}) {
  return (
    <nav
      aria-label="模块导读"
      className="mt-12 grid gap-3 border-t border-border pt-6 sm:grid-cols-2"
    >
      {previous && (
        <a
          className="rounded-xl border border-border bg-card p-4 hover:bg-accent"
          href={previous.href}
        >
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowLeft size={15} /> 上一篇
          </span>
          <strong>{previous.title}</strong>
        </a>
      )}
      {next && (
        <a
          className="rounded-xl border border-border bg-card p-4 hover:bg-accent sm:col-start-2"
          href={next.href}
        >
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            下一篇 <ArrowRight size={15} />
          </span>
          <strong>{next.title}</strong>
        </a>
      )}
    </nav>
  )
}
