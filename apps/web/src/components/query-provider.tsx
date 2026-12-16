'use client'
import { useState, type ReactNode } from 'react'
import { createQueryClient } from '../lib/queries'
import { QueryClientProvider } from '@tanstack/react-query'

export function QueryProvider({ children }: { children: ReactNode }) {
  // 每个应用实例拥有独立内存缓存，服务端渲染时也不会在用户之间共享。
  const [client] = useState(createQueryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
