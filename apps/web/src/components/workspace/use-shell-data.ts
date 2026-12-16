'use client'
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queries } from '../../lib/queries'
import { clearAccessToken, goToLogin, isUnauthorized, request } from '../../lib/api'
import './workspace.css'

export type ShellSection = 'apps' | 'knowledge' | 'models'

export function useShellData() {
  const account = useQuery(queries.account)
  const spaces = useQuery(queries.spaces)
  const error = account.error ?? spaces.error
  useEffect(() => {
    if (isUnauthorized(error)) goToLogin()
  }, [error])
  return {
    data: account.data && spaces.data ? { user: account.data.user, spaces: spaces.data } : null,
    error: error?.message ?? '',
  }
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
