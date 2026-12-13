import { OllamaChatGateway } from './ollama-chat'
import { ProxyAgent } from 'undici'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { ModelConnection, type DataSource } from '@zhiliu/database'
import type { config } from '@zhiliu/config'
import {
  ExecutionError,
  OpenAICompatibleGateway,
  OpenAIResponsesGateway,
  type ModelGateway,
} from '@zhiliu/workflow-engine'
type Settings = ReturnType<typeof config>
function encryptionKey(value?: string) {
  if (!value || !/^[a-f0-9]{64}$/i.test(value))
    throw new ExecutionError('MODEL_ENCRYPTION_NOT_CONFIGURED')
  return Buffer.from(value, 'hex')
}
export function encryptKey(value: string, key: string | undefined, scope: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', encryptionKey(key), iv)
  cipher.setAAD(Buffer.from(scope))
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.')
}
export function decryptKey(value: string, key: string | undefined, scope: string) {
  try {
    const [v, iv, tag, data] = value.split('.')
    if (v !== 'v1') throw Error()
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(key),
      Buffer.from(iv, 'base64url'),
    )
    decipher.setAAD(Buffer.from(scope))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    throw new ExecutionError('MODEL_CREDENTIAL_UNAVAILABLE')
  }
}
export function assertEndpoint(value: string, allowed: string) {
  const u = new URL(value)
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    u.search ||
    u.hash ||
    !allowed
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .includes(u.hostname.toLowerCase())
  )
    throw new ExecutionError('MODEL_ENDPOINT_NOT_ALLOWED')
  return u.toString()
}
export async function connectionGateway(
  db: DataSource,
  workspaceId: string,
  id: string,
  s: Settings,
) {
  const row = await db
    .getRepository(ModelConnection)
    .createQueryBuilder('c')
    .addSelect('c.encryptedKey')
    .where('c.id=:id AND c.workspaceId=:workspaceId', { id, workspaceId })
    .getOne()
  if (!row || !row.enabled) throw new ExecutionError('MODEL_CONNECTION_UNAVAILABLE')
  assertEndpoint(row.baseUrl, s.MODEL_ALLOWED_HOSTS)
  const Gateway = row.apiProtocol === 'responses' ? OpenAIResponsesGateway : OpenAICompatibleGateway
  const options = {
    baseUrl: row.baseUrl,
    apiKey: decryptKey(row.encryptedKey, s.MODEL_ENCRYPTION_KEY, workspaceId + ':' + id),
    models: row.models,
    timeoutMs: s.MODEL_TIMEOUT_MS,
    maxTokens: s.MODEL_MAX_TOKENS,
    tokenParameter: row.tokenParameter,
    disableThinking: row.disableThinking,
  }
  if (!s.MODEL_PROXY_URL) return new Gateway(options)
  // Scope the proxy to model calls; never change the global fetch dispatcher.
  return {
    async generate(request: Parameters<ModelGateway['generate']>[0]) {
      const agent = new ProxyAgent(s.MODEL_PROXY_URL!)
      const fetcher: typeof fetch = (url, init) =>
        fetch(url, { ...init, dispatcher: agent } as RequestInit)
      try {
        return await new Gateway(options, fetcher).generate(request)
      } finally {
        await agent.destroy().catch(() => {})
      }
    },
  }
}
export function workspaceGateway(
  db: DataSource,
  workspaceId: string,
  s: Settings,
  legacy: ModelGateway,
): ModelGateway {
  return {
    async generate(request) {
      if (
        !request.connectionId &&
        s.OLLAMA_CHAT_MODELS.split(',')
          .map((x) => x.trim())
          .includes(request.model)
      )
        return new OllamaChatGateway(s).generate(request)
      return request.connectionId
        ? (await connectionGateway(db, workspaceId, request.connectionId, s)).generate(request)
        : legacy.generate(request)
    },
  }
}

// Embedding configuration belongs to the knowledge base; never persist credentials in snapshots.
export async function embedTexts(
  db: DataSource,
  workspaceId: string,
  connectionId: string,
  model: string,
  texts: string[],
  dimensions: number,
  s: Settings,
  signal?: AbortSignal,
) {
  const row = await db
    .getRepository(ModelConnection)
    .createQueryBuilder('c')
    .addSelect('c.encryptedKey')
    .where('c.id=:connectionId AND c.workspaceId=:workspaceId', { connectionId, workspaceId })
    .getOne()
  if (!row?.enabled) throw new ExecutionError('EMBEDDING_CONNECTION_UNAVAILABLE')
  assertEndpoint(row.baseUrl, s.MODEL_ALLOWED_HOSTS)
  const agent = s.MODEL_PROXY_URL ? new ProxyAgent(s.MODEL_PROXY_URL) : undefined
  try {
    const result = await fetch(new URL('embeddings', row.baseUrl.replace(/\/?$/, '/')), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([AbortSignal.timeout(60000), ...(signal ? [signal] : [])]),
      headers: {
        'Content-Type': 'application/json',
        Authorization:
          'Bearer ' +
          decryptKey(row.encryptedKey, s.MODEL_ENCRYPTION_KEY, workspaceId + ':' + connectionId),
      },
      body: JSON.stringify({ model, input: texts, encoding_format: 'float' }),
      ...(agent ? { dispatcher: agent } : {}),
    } as RequestInit)
    if (!result.ok) {
      if (result.status === 429) {
        const detail = (await result.json().catch(() => null)) as {
          error?: { type?: string; code?: string }
        } | null
        const quota =
          detail?.error?.type === 'insufficient_quota' ||
          ['insufficient_quota', 'credit_balance_exhausted'].includes(detail?.error?.code ?? '')
        throw new ExecutionError(quota ? 'EMBEDDING_QUOTA_EXCEEDED' : 'EMBEDDING_RATE_LIMITED')
      }
      throw new ExecutionError('EMBEDDING_PROVIDER_' + result.status)
    }
    const body = (await result.json()) as { data?: { index: number; embedding: number[] }[] }
    const vectors = body.data?.sort((a, b) => a.index - b.index)
    if (
      !vectors ||
      vectors.length !== texts.length ||
      vectors.some(
        (v, i) =>
          v.index !== i ||
          !Array.isArray(v.embedding) ||
          v.embedding.length !== dimensions ||
          v.embedding.some((n) => !Number.isFinite(n)) ||
          !v.embedding.some((n) => n !== 0),
      )
    )
      throw new ExecutionError('INVALID_EMBEDDING_DIMENSIONS')
    return vectors.map((v) => v.embedding)
  } finally {
    await agent?.destroy().catch(() => {})
  }
}

export { embedOllama } from './ollama'

export { OllamaChatGateway, localChatModels } from './ollama-chat'
