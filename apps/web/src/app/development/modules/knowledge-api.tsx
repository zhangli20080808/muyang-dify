import { CodeTabs } from '../reader/code-block'
import { EndpointCard } from './learning-api'
import { OpenApiDownload } from './learning-ui'

const root = '/api/v1/workspaces/WORKSPACE_ID/knowledge-bases'
const docs = '/KNOWLEDGE_BASE_ID/documents'
const doc = docs + '/DOCUMENT_ID'
const key = '-H "Authorization: Bearer ACCESS_TOKEN"'
const endpoint = (method: string, path: string) =>
  `curl -i -X ${method} 'http://127.0.0.1:4301${root}${path}' ${key}`
const body = (value: object) => ` -H 'Content-Type: application/json' -d '${JSON.stringify(value)}'`
const requestId = 'REQUEST_ID'
const json = (value: unknown) => JSON.stringify(value, null, 2)
const config = {
  name: '产品资料',
  provider: 'ollama',
  connectionId: null,
  model: 'embeddinggemma',
  dimensions: 768,
}
const database = {
  id: 'KNOWLEDGE_BASE_ID',
  workspaceId: 'WORKSPACE_ID',
  ...config,
  createdAt: '2026-01-01T00:00:00.000Z',
}
const accepted = { accepted: true }
const noSession = {
  status: 401,
  code: 'UNAUTHENTICATED',
  message: '登录令牌无效或已过期，请重新登录',
}
const missingDoc = { status: 404, code: 'NOT_FOUND', message: '文档不存在' }
const examples = [
  {
    method: 'GET',
    path: '',
    status: 200,
    details: '当前空间成员可读取列表，无请求体。',
    data: [database],
    error: noSession,
  },
  {
    method: 'POST',
    path: '',
    status: 201,
    suffix: body(config),
    details: '本地 Ollama 不填写连接 ID。模型和维度须与实际嵌入输出一致。',
    data: database,
    error: { status: 400, code: 'INVALID_INPUT', message: '知识库配置无效' },
  },
  {
    method: 'GET',
    path: docs,
    status: 200,
    details: '返回文档状态及有效切片数。示例为空列表。',
    data: [],
    error: noSession,
  },
  {
    method: 'GET',
    path: doc + '/source',
    status: 200,
    details: '集中读取单份原文，响应禁止缓存。',
    data: { id: 'DOCUMENT_ID', name: '产品资料.md', source: '产品保修三年。' },
    error: missingDoc,
  },
  {
    method: 'GET',
    path: doc + '/chunks',
    query: '?limit=20',
    status: 200,
    details: 'limit 为 1–50，默认 20。下一页使用 nextCursor。示例文档尚无有效切片。',
    data: { items: [], nextCursor: null },
    error: {
      status: 409,
      code: 'CHUNK_CURSOR_STALE',
      message: '切片索引已变化，请从第一页重新查看',
    },
  },
  {
    method: 'POST',
    path: docs,
    status: 202,
    suffix: " -F 'file=@产品资料.md'",
    details:
      '以 multipart 的 file 字段上传 UTF-8 TXT 或 Markdown，单文件最多 256 KiB。202 表示后台入库已排队。',
    data: {
      id: 'DOCUMENT_ID',
      knowledgeBaseId: 'KNOWLEDGE_BASE_ID',
      name: '产品资料.md',
      checksum: 'SHA256_CHECKSUM',
      status: 'queued',
      activeGeneration: null,
      processingGeneration: null,
      errorCode: null,
      deletedAt: null,
      leaseExpiresAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    error: { status: 400, code: 'INVALID_FILE', message: '只支持 UTF-8 TXT、Markdown 文件' },
  },
  {
    method: 'POST',
    path: doc + '/retry',
    status: 202,
    details: '无请求体，重新排队构建。旧有效代次保留至新索引完成。',
    data: accepted,
    error: { status: 409, code: 'DOCUMENT_BUSY', message: '文档正在排队或处理中' },
  },
  {
    method: 'DELETE',
    path: doc,
    status: 200,
    details: '无请求体。删除后停止该文档的召回，向量由后台清理。',
    data: accepted,
    error: missingDoc,
  },
  {
    method: 'POST',
    path: '/KNOWLEDGE_BASE_ID/search',
    status: 200,
    suffix: body({ query: '产品保修多久？', topK: 5 }),
    details: 'query 为 1–2000 字符，topK 为 1–10，默认 5。结果是检索片段。',
    data: [
      {
        id: 'CHUNK_ID',
        documentId: 'DOCUMENT_ID',
        documentName: '产品资料.md',
        content: '产品保修三年。',
        startLine: 1,
        endLine: 1,
        score: 0.82,
      },
    ],
    error: {
      status: 503,
      code: 'RETRIEVAL_FAILED',
      message: '检索失败，请检查嵌入模型连接、维度和向量服务',
    },
  },
]

type Api = { method: string; path: string; title: string; auth: string }

export function KnowledgeApi({ apis, openApi }: { apis: Api[]; openApi: string }) {
  return (
    <>
      <div className="grid gap-4">
        {apis.map((api) => {
          const path = api.path
            .replaceAll(':workspaceId', 'WORKSPACE_ID')
            .replaceAll(':knowledgeBaseId', 'KNOWLEDGE_BASE_ID')
            .replaceAll(':documentId', 'DOCUMENT_ID')
          const example = examples.find(
            (entry) => entry.method === api.method && root + entry.path === path,
          )
          if (!example) return null
          return (
            <EndpointCard key={api.method + api.path} api={api} status={example.status}>
              <div className="mb-3 text-sm text-muted-foreground">{example.details}</div>
              <CodeTabs
                label={api.title + '示例'}
                examples={[
                  {
                    id: 'request',
                    title: '请求示例',
                    text:
                      endpoint(example.method, example.path + (example.query ?? '')) +
                      (example.suffix ?? ''),
                    language: 'bash',
                  },
                  {
                    id: 'success',
                    title: '成功响应',
                    text: json({ data: example.data, requestId }),
                    language: 'json',
                  },
                  {
                    id: 'error',
                    title: '常见错误响应',
                    text: json({
                      error: { code: example.error.code, message: example.error.message },
                      requestId,
                    }),
                    label: `HTTP ${example.error.status} · JSON`,
                    language: 'json',
                  },
                ]}
              />
            </EndpointCard>
          )
        })}
      </div>
      <div className="mt-4">
        <OpenApiDownload href={openApi} />
      </div>
    </>
  )
}
