import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Disclosure({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <details className={cn('group/disclosure', className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open/disclosure:rotate-90 motion-reduce:transition-none"
        />
        <span className="min-w-0 wrap-anywhere">{title}</span>
      </summary>
      {children}
    </details>
  )
}
