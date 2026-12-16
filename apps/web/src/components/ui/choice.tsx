import type { ComponentProps } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

type ChoiceProps = Omit<ComponentProps<'input'>, 'type'>

export function Checkbox({ className, ...props }: ChoiceProps) {
  return (
    <span className={cn('relative inline-flex size-4 shrink-0 align-middle', className)}>
      <input
        {...props}
        type="checkbox"
        className="peer size-4 cursor-pointer appearance-none rounded-[5px] border border-muted-foreground/60 bg-card transition-colors checked:border-primary checked:bg-primary hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 forced-colors:appearance-auto"
      />
      <Check
        aria-hidden
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 size-4 scale-75 text-primary-foreground opacity-0 peer-checked:opacity-100 forced-colors:hidden"
      />
    </span>
  )
}

// 整张答案卡负责呈现选中状态，保留单选组的方向键和读屏语义。
export function RadioCardInput(props: ChoiceProps) {
  return <input {...props} type="radio" className="sr-only" />
}
