'use client'
import { useEffect, useState } from 'react'
import type { WorkspaceSummary } from '@zhiliu/contracts'
import { clearAccessToken, goToLogin, isUnauthorized, request } from '../../lib/api'
import './workspace.css'

export type ShellSection = 'apps' | 'knowledge' | 'models'
type ShellUser = { name: string; email: string }

// 独立页面没有工作台传入的账号与空间信息，在这里读取一次。
export function useShellData() {
  const [data, setData] = useState<{ spaces: WorkspaceSummary[]; user: ShellUser } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    Promise.all([
      request<{ user: ShellUser }>('/auth/me'),
      request<WorkspaceSummary[]>('/workspaces'),
    ])
      .then(([me, spaces]) => {
        if (active) setData({ spaces, user: me.user })
      })
      .catch((e) => {
        if (!active) return
        if (isUnauthorized(e)) goToLogin()
        else setError((e as Error).message)
      })
    return () => {
      active = false
    }
  }, [])
  return { data, error }
}

export async function signOut() {
  try {
    await request('/auth/logout', { method: 'POST' })
  } catch {
    // 令牌已失效时也直接回到登录页。
  }
  clearAccessToken()
  window.location.assign('/')
}
