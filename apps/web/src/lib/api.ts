const TOKEN_KEY = 'zhiliu_access_token'
export function saveAccessToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token)
}
export function clearAccessToken() {
  sessionStorage.removeItem(TOKEN_KEY)
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function response<T>(
  path: string,
  init?: RequestInit,
): Promise<{ data: T; headers: Headers; page?: { nextCursor: string | null; hasMore: boolean } }> {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const headers = new Headers(init?.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch('/api/v1' + path, { ...init, headers, credentials: 'omit' })
  if (res.status === 204) return { data: undefined as T, headers: res.headers }
  const json = await res.json()
  if (!res.ok) {
    if (res.status === 401) clearAccessToken()
    throw new ApiError(res.status, json.error?.message ?? '请求失败')
  }
  return { data: json.data, headers: res.headers, page: json.page }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return (await response<T>(path, init)).data
}
