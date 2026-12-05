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
