'use client'

import type { ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'

export { SelectItem }

// Radix 用空字符串显示占位符。清空操作单独映射，避免把占位文本当作表单值。
const clearValue = '__clear_selection__'

type Props = {
  value: string | number
  onValueChange: (value: string) => void
  children: ReactNode
  placeholder?: string
  clearable?: boolean
  required?: boolean
  disabled?: boolean
  className?: string
  'aria-label'?: string
}

export function FormSelect({
  value,
  onValueChange,
  children,
  placeholder = '请选择',
  clearable,
  required,
  disabled,
  className,
  ...props
}: Props) {
  return (
    <Select
      value={String(value)}
      required={required}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next === clearValue ? '' : next)}
    >
      <SelectTrigger className={className} {...props}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent collisionPadding={10}>
        {clearable && !required && value !== '' && (
          <SelectItem value={clearValue} className="text-muted-foreground">
            清空选择
          </SelectItem>
        )}
        {children}
      </SelectContent>
    </Select>
  )
}
