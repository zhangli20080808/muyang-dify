import type { SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
export function NativeSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn('native-select', className)} {...props} />
}
