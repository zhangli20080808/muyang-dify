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
  if (!(init?.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch('/api/v1' + path, { ...init, headers, credentials: 'omit' })
  if (res.status === 204) return { data: undefined as T, headers: res.headers }
  const json = await res.json()
  if (!res.ok) {
    if (res.status === 401 && sessionStorage.getItem(TOKEN_KEY) === token) clearAccessToken()
    throw new ApiError(res.status, json.error?.message ?? '请求失败')
  }
  return { data: json.data, headers: res.headers, page: json.page }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  return (await response<T>(path, init)).data
}

export function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401
}
export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404
}
// 只接受章节锚点或站内 /w/ 路径，登录后不能跳到外部地址。
export function safeNext(value: string | null | undefined) {
  if (value && /^\/learn(?:#[a-z0-9-]+)?$/.test(value)) return value
  return value && /^\/w\/[A-Za-z0-9_-]+(?:\/[^\s\\#?]*)?$/.test(value) ? value : ''
}
export function returnPath() {
  return safeNext(new URLSearchParams(window.location.search).get('next'))
}
// 令牌按标签页保存；新标签页或登录失效时带回跳地址去登录。
export function goToLogin(next = window.location.pathname) {
  const target = safeNext(next)
  window.location.assign(target ? '/?next=' + encodeURIComponent(target) : '/')
}

/**
 * 读取运行事件流
 * @param path 路径
 * @param signal 取消信号
 * @param onEvent 事件处理函数
  event: message
  data: {"content": "hello"}
  id: 1

  event: done
  data: {}


  Uint8Array chunk
      ↓ TextDecoder (stream 模式)
  字符串 buffer
      ↓ 找 \n\n 边界
  独立事件块 block
      ↓ 按行解析
  event: / data: / id: 三字段
      ↓ JSON.parse(data)
  触发 onEvent(type, parsedData, id)
 */
export async function readEventStream(
  path: string,
  signal: AbortSignal,
  onEvent: (type: string, data: Record<string, unknown>, id?: number) => void,
) {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const result = await fetch('/api/v1' + path, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'omit',
  })
  if (!result.ok) {
    if (result.status === 401 && sessionStorage.getItem(TOKEN_KEY) === token) clearAccessToken()
    throw new ApiError(result.status, '无法读取运行事件')
  }
  if (!result.body) throw new Error('浏览器不支持流式响应')
  const reader = result.body.getReader(),
    decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      if (buffer.length > 1048576) throw new Error('运行事件过大')
      let boundary: number
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        const lines = block.split('\n'),
          event = lines
            .find((l) => l.startsWith('event:'))
            ?.slice(6)
            .trim(),
          data = lines
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim())
            .join('\n'),
          id = lines
            .find((l) => l.startsWith('id:'))
            ?.slice(3)
            .trim()
        if (event && data) onEvent(event, JSON.parse(data), id ? Number(id) : undefined)
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
