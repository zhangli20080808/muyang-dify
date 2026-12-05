const TOKEN_KEY = 'zhiliu_access_token'
export function saveAccessToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token)
}
export function clearAccessToken() {
  sessionStorage.removeItem(TOKEN_KEY)
}
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const headers = new Headers(init?.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch('/api/v1' + path, { ...init, headers, credentials: 'omit' })
  if (res.status === 204) return undefined as T
  const json = await res.json()
  if (!res.ok) {
    if (res.status === 401) clearAccessToken()
    throw new Error(json.error?.message ?? '请求失败')
  }
  return json.data
}
