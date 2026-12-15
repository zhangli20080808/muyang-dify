import { ThemeToggle } from './theme-toggle'
import { Workflow } from 'lucide-react'
export function Brand({ caption }: { caption?: string }) {
  return (
    <div className="brand-row">
      <a href="/" className="wordmark">
        <span className="brand-symbol">
          <Workflow size={20} strokeWidth={2.2} />
        </span>
        <span>
          沐阳 <span className="font-normal text-muted-foreground">AI</span>
          {caption && (
            <small className="block text-[11px] font-normal tracking-normal text-muted-foreground">
              {caption}
            </small>
          )}
        </span>
      </a>
      <ThemeToggle />
    </div>
  )
}
