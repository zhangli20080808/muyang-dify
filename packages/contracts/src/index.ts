export interface ApiResponse<T> {
  data: T
  requestId: string
}
export interface CurrentUser {
  id: string
  email: string
  name: string
}
export interface WorkspaceSummary {
  id: string
  name: string
  role: string
}
export interface HealthStatus {
  status: 'ready' | 'degraded'
  services: { postgres: boolean; qdrant: boolean; worker: boolean }
}

export interface AuthResult {
  user: CurrentUser
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

// 百炼兼容接口未指定 dimensions 时返回的默认维度。索引和查询必须保持一致。
export const bailianUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
export const bailianEmbeddings = [
  { model: 'text-embedding-v1', dimensions: 1536 },
  { model: 'text-embedding-v2', dimensions: 1536 },
  { model: 'text-embedding-v3', dimensions: 1024 },
  { model: 'text-embedding-v4', dimensions: 1024 },
]
export function isBailian(url?: string) {
  return url?.replace(/\/$/, '') === bailianUrl
}
