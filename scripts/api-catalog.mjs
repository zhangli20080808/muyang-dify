import knowledge from '../apps/api/src/knowledge/knowledge.dto.ts'
import publications from '../apps/api/src/publications/publications.dto.ts'
import models from '../apps/api/src/models/models.dto.ts'
import { zodToJsonSchema } from 'zod-to-json-schema'
import auth from '../apps/api/src/auth/dto/auth.schema.ts'
import apps from '../apps/api/src/apps/apps.dto.ts'
import workflows from '../apps/api/src/workflows/workflows.dto.ts'
import runs from '../apps/api/src/runs/runs.dto.ts'
import protocol from '../packages/workflow-schema/src/index.ts'
export const phases = [
  {
    number: 6,
    id: 'phase-06',
    label: '六期 · 知识库检索',
    description: '文档上传、向量入库、检索及工作流知识节点。',
  },
  {
    number: 5,
    id: 'phase-05',
    label: '五期 · 应用发布与调用',
    description:
      '发布快照、成员应用页、固定版本 API Key、异步调用与结果查询；复用前期认证和 Worker。',
  },
  {
    number: 4,
    id: 'phase-04',
    label: '四期 · 模型服务管理',
    description: '新增模型连接列表、创建、修改及真实连接测试；沿用三期模型目录和运行接口。',
  },
  {
    number: 1,
    id: 'phase-01',
    label: '一期 · 认证与工作空间',
    description: '本期新增登录、注册、身份、注销、工作空间及健康检查；不依赖二期、三期接口。',
  },
  {
    number: 2,
    id: 'phase-02',
    label: '二期 · 应用管理与工作流草稿',
    description: '本期仅新增应用管理、草稿读写和校验；登录请复用一期接口。',
  },
  {
    number: 3,
    id: 'phase-03',
    label: '三期 · 模型目录与工作流运行',
    description:
      '本期仅新增模型目录、创建运行、运行历史/详情、取消及 SSE；登录和保存草稿分别复用一期、二期。',
  },
]
const W = 'workspaces/:workspaceId',
  A = W + '/apps',
  R = A + '/:appId',
  D = R + '/workflow/draft',
  J = R + '/runs'
// Explicit introduction phase prevents a newly added route from silently falling into an old phase.
const routes = [
  [1, 'GET', 'learning/progress', '我的学习进度'],
  [1, 'PUT', 'learning/progress/:chapter', '设置章节状态'],
  [1, 'GET', 'learning/notes', '搜索我的笔记'],
  [1, 'GET', 'learning/chapters/:chapter/notes', '章节笔记列表'],
  [1, 'POST', 'learning/chapters/:chapter/notes', '创建章节笔记'],
  [1, 'PUT', 'learning/chapters/:chapter/notes/:id', '更新章节笔记'],
  [1, 'DELETE', 'learning/chapters/:chapter/notes/:id', '删除章节笔记'],
  [6, 'GET', W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/source', '读取文档原文'],
  [
    6,
    'GET',
    W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/chunks',
    '分页读取文档切片',
  ],
  [6, 'GET', W + '/knowledge-bases', '知识库列表'],
  [6, 'POST', W + '/knowledge-bases', '创建知识库'],
  [6, 'GET', W + '/knowledge-bases/:knowledgeBaseId' + '/documents', '文档状态列表'],
  [6, 'POST', W + '/knowledge-bases/:knowledgeBaseId' + '/documents', '上传文档'],
  [6, 'POST', W + '/knowledge-bases/:knowledgeBaseId' + '/documents/:documentId/retry', '重建文档'],
  [6, 'DELETE', W + '/knowledge-bases/:knowledgeBaseId' + '/documents/:documentId', '删除文档'],
  [6, 'POST', W + '/knowledge-bases/:knowledgeBaseId' + '/search', '检索知识库'],

  [5, 'GET', R + '/releases', '发布版本列表'],
  [5, 'POST', R + '/releases', '发布已保存草稿'],
  [5, 'GET', R + '/published', '成员应用输入输出定义'],
  [5, 'DELETE', R + '/published', '停止发布'],
  [5, 'POST', R + '/published/runs', '成员创建应用运行'],
  [5, 'GET', R + '/published/runs', '我的应用运行历史'],
  [5, 'GET', R + '/published/runs/:runId', '我的应用运行结果'],
  [5, 'GET', R + '/api-keys', '应用密钥列表'],
  [5, 'POST', R + '/api-keys', '签发固定版本应用密钥'],
  [5, 'POST', R + '/api-keys/:keyId/reveal', '管理员查看应用密钥'],
  [5, 'DELETE', R + '/api-keys/:keyId', '撤销应用密钥'],
  [5, 'POST', 'invoke/apps/:appId/runs', '业务系统创建运行'],
  [5, 'GET', 'invoke/apps/:appId/runs/:runId', '业务系统查询结果'],
  [4, 'GET', W + '/model-connections', '模型连接列表'],
  [4, 'POST', W + '/model-connections', '创建模型连接'],
  [4, 'PATCH', W + '/model-connections/:connectionId', '修改模型连接'],
  [4, 'POST', W + '/model-connections/:connectionId/test', '真实连接测试'],
  [1, 'GET', 'health/live', '存活检查'],
  [1, 'GET', 'health/ready', '依赖就绪检查'],
  [1, 'POST', 'auth/login', '登录'],
  [1, 'POST', 'auth/register', '注册并登录'],
  [1, 'GET', 'auth/me', '当前身份'],
  [1, 'POST', 'auth/logout', '退出登录'],
  [1, 'GET', 'workspaces', '我的工作空间'],
  [1, 'GET', 'workspaces/:id', '工作空间详情'],
  [2, 'GET', A, '应用列表'],
  [2, 'POST', A, '创建工作流应用'],
  [2, 'GET', R, '应用详情'],
  [2, 'PATCH', R, '修改应用资料'],
  [2, 'DELETE', R, '归档应用'],
  [2, 'POST', R + '/restore', '恢复应用'],
  [2, 'GET', D, '读取工作流草稿'],
  [2, 'PUT', D, '保存工作流草稿'],
  [2, 'POST', R + '/workflow/validate', '校验工作流'],
  [3, 'GET', W + '/models', '模型配置状态与目录'],
  [3, 'POST', J, '创建运行'],
  [3, 'GET', J, '最近运行列表'],
  [3, 'GET', J + '/:runId', '运行详情与节点结果'],
  [3, 'POST', J + '/:runId/cancel', '取消运行'],
  [3, 'GET', J + '/:runId/events', '运行事件流与回放'],
]
const methodDescriptions = {
  ['GET ' + W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/source']: [
    '文档 ID；无需请求体',
    '200：单份原文；404：库或文档不可读取',
  ],
  ['GET ' + W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/chunks']: [
    'limit 默认 20（1–50）；cursor 取上一页 nextCursor',
    '200：有效切片及下一页游标；409：索引变化，清空游标重试',
  ],
  ['GET ' + R + '/releases']: ['无；最近50个版本', '200：当前发布版本 ID 和历史版本摘要'],
  ['POST ' + R + '/releases']: [
    '{revision}；必须是已保存修订号',
    '201：不可变发布版本；400：流程不可执行；412：草稿变化',
  ],
  ['GET ' + R + '/published']: ['无', '200：应用名、版本、输入与输出；不含节点配置；404：未发布'],
  ['DELETE ' + R + '/published']: ['无', '204：阻止成员页及 API Key 新调用，已接受任务继续'],
  ['POST ' + R + '/published/runs']: [
    '{releaseId, inputs, conversationId?}，成员可传 UUID 继续同版本对话',
    '202：异步任务；412：版本变化；429：应用队列上限',
  ],
  ['GET ' + R + '/published/runs']: [
    '可选 conversationId (UUID)',
    '200：本人最近 20 次运行，指定会话时最多 100 次',
  ],
  ['GET ' + R + '/published/runs/:runId']: ['无', '200：当前用户应用运行结果；404：其他用户记录'],
  ['GET ' + R + '/api-keys']: ['无；最近100条', '200：密钥摘要，不返回原值或散列'],
  ['POST ' + R + '/api-keys']: [
    '{name,releaseId,expiresInDays?,rateLimitPerMinute?}',
    '201：密钥仅返回一次；默认90天、20次创建/分钟',
  ],
  ['POST ' + R + '/api-keys/:keyId/reveal']: [
    '无；owner/admin，登录 JWT',
    '200：apiKey；旧密钥或失效密钥409；解密不可用503',
  ],
  ['DELETE ' + R + '/api-keys/:keyId']: ['无', '204：立即撤销，后续创建和查询拒绝'],
  ['POST invoke/apps/:appId/runs']: [
    '{inputs}；Bearer 应用 API Key，不是 JWT',
    '202：固定版本任务；401：失效密钥；409：停止/归档；429：限流',
  ],
  ['GET invoke/apps/:appId/runs/:runId']: [
    'Bearer 应用 API Key',
    '200：仅此密钥创建的运行；404：其他密钥记录',
  ],
  ['GET ' + W + '/model-connections']: ['无', '200：脱敏连接列表'],
  ['POST ' + W + '/model-connections']: [
    '{name,baseUrl,apiKey,models,enabled?,apiProtocol?,tokenParameter?,disableThinking?}',
    '201：脱敏连接；400：地址或参数错误；503：加密配置缺失',
  ],
  ['PATCH ' + W + '/model-connections/:connectionId']: [
    '可修改连接资料；省略 apiKey 保留原密钥',
    '200：脱敏连接；404：空间归属不符',
  ],
  ['POST ' + W + '/model-connections/:connectionId/test']: [
    '{model}；发起一次真实模型请求',
    '200：{ok,model,durationMs,errorCode?}；403：非管理员',
  ],
  ['GET ' + A]: [
    'search?、archived?、limit?、cursor? 查询参数',
    '200：{data,page:{nextCursor,hasMore},requestId}',
  ],
  ['POST ' + A]: [
    '{name, description?, type:"workflow", template?}，可选 chat、knowledge 或 tool',
    '201：应用与初始草稿同事务创建，返回应用资料',
  ],
  ['GET ' + R]: ['路径 workspaceId、appId；无请求体', '200：应用详情；404：归属不符或不存在'],
  ['PATCH ' + R]: [
    '{name?,description?}；可修改名称、描述，不能修改所属空间',
    '200：更新后的应用；409：应用已归档',
  ],
  ['DELETE ' + R]: [
    '路径 workspaceId、appId；无请求体',
    '204：归档成功，无响应体；数据保留，可恢复',
  ],
  ['POST ' + R + '/restore']: ['路径 workspaceId、appId；无请求体', '200：恢复后的应用'],
  ['GET ' + D]: [
    '路径 workspaceId、appId；无请求体',
    '200：{definition,schemaVersion,revision,updatedAt}，响应头 ETag',
  ],
  ['PUT ' + D]: [
    '{schemaVersion:1,definition}；必传 If-Match，原样使用 ETag（含双引号）',
    '200：新草稿和新 ETag；400：协议错误；409：归档；428：缺条件；412：修订冲突',
  ],
  ['POST ' + R + '/workflow/validate']: [
    '完整 definition 对象，不包裹 definition 字段',
    '200：{valid,issues}；400：协议错误',
  ],
  ['GET ' + J]: [
    '路径 workspaceId、appId；无请求体',
    '200：最近 20 次运行摘要，按创建时间与 ID 降序',
  ],
  ['POST ' + J]: [
    '{revision,inputs}；revision 使用最近保存成功的草稿修订号',
    '202：排队中的运行记录；400：输入/配置/不支持节点；409：模型未配置/归档；412：修订冲突；429：配额',
  ],
}
export function enrichApis(apis) {
  return apis.map((api) => {
    const raw = api.path.replace('/api/v1/', ''),
      route = routes.find((r) => r[1] === api.method && r[2] === raw)
    if (!route) throw new Error('请为新增接口声明引入阶段：' + api.method + ' ' + api.path)
    return {
      ...api,
      request: methodDescriptions[api.method + ' ' + raw]?.[0] ?? api.request,
      response: methodDescriptions[api.method + ' ' + raw]?.[1] ?? api.response,
      auth:
        route[0] === 5
          ? raw.startsWith('invoke/')
            ? 'Bearer 应用 API Key；固定版本与应用范围'
            : raw.includes('/api-keys') ||
                (api.method !== 'GET' && !raw.endsWith('/published/runs'))
              ? 'Bearer JWT + owner/admin'
              : 'Bearer JWT + 空间成员；运行记录仅本人'
          : raw.includes('/model-connections')
            ? api.method === 'GET'
              ? 'Bearer JWT + 空间成员'
              : 'Bearer JWT + owner/admin'
            : raw.startsWith('workspaces/') && route[0] >= 2
              ? api.method === 'GET' ||
                raw.endsWith('/validate') ||
                (api.method === 'POST' && raw === W + '/knowledge-bases/:knowledgeBaseId/search')
                ? 'Bearer JWT + 空间成员；viewer 可读取'
                : 'Bearer JWT + owner/admin/editor'
              : api.auth,
      title: route[3],
      phase: route[0],
      change: '新增',
      openapiPath: api.path.replace(/:(\w+)/g, '{$1}'),
    }
  })
}
const ref = (name) => ({ $ref: '#/components/schemas/' + name })
const str = () => ({ type: 'string' })
const integer = () => ({ type: 'integer' })
const date = () => ({ type: 'string', format: 'date-time' })
const fieldNotes = {
  chapter: ['章节编号', '课程中稳定的章节标识'],
  title: ['笔记名称', '本人填写的笔记名称'],
  deleted: ['删除结果', '成功删除时返回 true'],
  userId: ['用户编号', '登录用户标识'],
  chunkCount: ['有效切片数', '当前有效索引代次的切片总数'],
  items: ['切片列表', '按切片编号升序返回的当前页'],
  generation: ['索引代次', '当前有效切片所属的索引代次'],
  ordinal: ['切片编号', '切片在文档中的顺序，从 0 开始'],
  localModels: ['本地模型', '已安装且列入服务端许可的 Ollama 生成模型'],
  provider: ['嵌入来源', '嵌入来源，openai 为云端连接，ollama 为服务端本地模型'],
  content: ['片段正文', '检索命中的原文片段'],
  dimensions: ['向量维度', '向量维度，必须与嵌入模型实际输出一致'],
  checksum: ['原文校验', '原文 SHA-256 校验和'],
  activeGeneration: ['有效代次', '当前可检索的索引代次，未入库时为空'],
  processingGeneration: ['处理代次', '当前后台处理代次，未处理时为空'],
  deletedAt: ['删除时间', '逻辑删除时间，未删除时为空'],
  documentId: ['文档标识', '来源文档唯一标识'],
  documentName: ['文档名称', '上传文档的名称'],
  startLine: ['起始行号', '片段在原文中的起始行号，从 1 开始'],
  endLine: ['结束行号', '片段在原文中的结束行号，包含该行'],
  score: ['相似分数', '向量余弦相似度，不代表事实正确率'],
  accepted: ['接受状态', '是否已接受文档重建或删除操作'],

  expiresAt: ['到期时间', '凭据有效期截止时间'],
  publishedReleaseId: ['当前发布版本', '当前供成员使用的发布版本 ID，未发布为 null'],
  releases: ['发布历史', '最近50个不可变发布版本摘要'],
  template: ['应用模板', 'chat / knowledge / tool'],
  conversationId: ['会话标识', '同一用户、应用、版本下复用的 UUID'],
  tool: ['只读工具', 'catalog 查询示例库存'],
  releaseId: ['发布版本标识', '不可变发布版本 ID，API Key 固定绑定此版本'],
  version: ['发布版本号', '应用内串行递增版本号'],
  sourceRevision: ['来源修订号', '发布时读取的草稿修订号'],
  prefix: ['密钥前缀', '用于识别密钥，不可作为凭据'],
  revokedAt: ['撤销时间', '密钥撤销时间，未撤销为 null'],
  lastUsedAt: ['最近调用时间', '最近成功创建任务时间，未调用为 null'],
  expiresInDays: ['有效天数', '默认90天，1–365天'],
  rateLimitPerMinute: ['创建任务限额', '数据库原子计数；每分钟1–60次，默认20'],
  source: ['运行来源', 'draft 草稿调试、published 成员调用、api 密钥调用'],
  apiKeyId: ['签发密钥标识', '发起任务的应用密钥 ID；非密钥调用为 null'],
  legacyConfigured: ['旧配置状态', '服务端环境模型密钥是否就绪'],
  connections: ['连接目录', '已启用的工作空间模型连接及模型标识'],
  connectionName: ['连接名称', '用于节点模型选择的连接显示名称'],
  keyConfigured: ['凭据状态', '是否已保存模型凭据'],
  keyMask: ['密钥掩码', '固定掩码，不暴露密钥长度或尾号'],
  durationMs: ['调用耗时', '连接测试耗时，单位毫秒'],
  ok: ['测试结果', '真实模型测试是否成功'],
  errorCode: ['失败代码', '脱敏错误代码，不含供应商正文'],
  connectionId: ['连接标识', '所属工作空间的模型连接 ID'],
  baseUrl: ['服务地址', '管理员配置的允许域名 HTTPS 地址'],
  apiKey: ['模型密钥', '仅写入，加密存储，不返回明文'],
  enabled: ['启用状态', '是否允许节点运行使用此连接'],
  apiProtocol: ['调用协议', 'chat_completions 或 responses，默认兼容旧连接'],
  tokenParameter: ['令牌参数', '供应商支持的 Token 参数名'],
  disableThinking: ['思考参数', '是否发送禁用思考参数'],
  email: ['邮箱地址', '邮箱地址，去除首尾空白后按邮箱格式校验，最多 254 字符'],
  password: ['登录密码', '登录密码，校验账号凭证，不会出现在响应中'],
  name: ['应用名称', '应用名称，1–60 字符，首尾空白自动去除'],
  description: ['应用描述', '应用描述，最多 500 字符，省略时为空字符串'],
  type: ['应用类型', '应用类型，目前只支持 workflow'],
  id: ['资源标识', '资源标识，由服务端生成或在定义中指定的唯一标识'],
  workspaceId: ['空间标识', '工作空间标识，必须属于当前用户可访问的空间'],
  appId: ['应用标识', '应用标识，必须属于目标工作空间'],
  createdById: ['创建者标识', '创建者标识，发起创建操作的用户 ID'],
  createdAt: ['创建时间', '创建时间，UTC ISO 8601 格式'],
  updatedAt: ['更新时间', '更新时间，UTC ISO 8601 格式'],
  archivedAt: ['归档时间', '归档时间，未归档时为 null'],
  user: ['用户信息', '用户信息，仅包含公开身份字段，不包含密码摘要'],
  accessToken: ['访问令牌', '访问令牌，作为 Bearer JWT 用于后续受保护接口'],
  tokenType: ['令牌类型', '令牌类型，固定为 Bearer'],
  expiresIn: ['有效秒数', '有效秒数，新签发令牌有效期为 31536000 秒（365 天）'],
  role: ['成员角色', '成员角色，owner、admin、editor 具有写权限，viewer 仅有读权限'],
  error: ['错误信息', '错误信息，包含业务错误码和可读说明'],
  code: ['错误代码', '错误代码，用于识别失败原因或校验问题'],
  message: ['错误说明', '错误说明，描述失败原因或校验结果'],
  requestId: ['请求标识', '请求标识，用于关联本次请求与服务端日志'],
  schemaVersion: ['协议版本', '协议版本，目前固定为 1'],
  definition: ['流程定义', '流程定义，包含节点与连线；图语义由服务端进一步校验'],
  revision: ['草稿修订号', '草稿修订号，用于并发控制，运行时必须与当前草稿一致'],
  inputs: ['输入参数', '输入参数，开始节点的变量声明或本次运行的变量取值'],
  nodes: ['流程节点', '流程节点，最多 200 个节点，按 kind 指定节点类型与配置'],
  edges: ['流程连线', '流程连线，最多 1000 条，指定源节点、目标节点及端口'],
  label: ['节点名称', '节点名称，画布中展示的标题，最多 100 字符'],
  position: ['画布位置', '画布位置，节点在画布中的横纵坐标'],
  x: ['横向坐标', '横向坐标，必须是有限数值'],
  y: ['纵向坐标', '纵向坐标，必须是有限数值'],
  kind: ['节点类型', '节点类型，区分开始、大模型、HTTP、条件、知识检索和结束节点'],
  config: ['节点配置', '节点配置，字段由节点类型决定'],
  outputs: ['输出字段', '输出字段，声明结束节点输出的名称、类型和变量引用'],
  model: ['模型标识', '模型标识，必须匹配服务端配置的可用模型'],
  systemPrompt: ['系统提示词', '系统提示词，支持上游变量模板，最多 20000 字符'],
  userPrompt: ['用户提示词', '用户提示词，支持上游变量模板，最多 20000 字符'],
  temperature: ['采样温度', '采样温度，范围 0–2，影响模型生成的随机性'],
  url: ['请求地址', '请求地址，HTTP 节点的目标 URL，执行可用性以服务端支持范围为准'],
  method: ['请求方法', '请求方法，GET、POST、PUT、PATCH 或 DELETE'],
  headers: ['请求头部', '请求头部，键值映射，每项值最多 4000 字符'],
  body: ['请求内容', '请求内容，HTTP 请求体模板，最多 20000 字符'],
  ref: ['变量引用', '变量引用，包含上游节点标识和输出字段，可为空'],
  nodeId: ['节点标识', '节点标识，对应工作流中的节点 ID'],
  field: ['变量字段', '变量字段，被引用的上游节点输出字段名'],
  required: ['是否必填', '是否必填，声明输入变量是否必须提供'],
  operator: ['比较运算符', '比较运算符，支持相等、不等、大小比较或包含判断'],
  value: ['比较数值', '比较数值，字符串、有限数字或布尔值，须匹配引用变量类型'],
  knowledgeBaseId: ['知识库标识', '知识库标识，指定检索的知识库；执行可用性以服务端为准'],
  query: ['检索内容', '检索内容，支持上游变量模板'],
  topK: ['召回数量', '召回数量，1–100 之间的整数'],
  source: ['源节点标识', '源节点标识，连线起点对应的节点 ID'],
  target: ['目标节点标识', '目标节点标识，连线终点对应的节点 ID'],
  sourceHandle: ['源端口标识', '源端口标识，普通节点为 out，条件节点为 true 或 false'],
  targetHandle: ['目标端口标识', '目标端口标识，目前固定为 in'],
  level: ['问题级别', '问题级别，error 表示错误，info 表示提示'],
  edgeId: ['连线标识', '连线标识，出现校验问题的连线 ID，可省略'],
  path: ['字段路径', '字段路径，定位出现校验问题的字段，可省略'],
  runId: ['运行标识', '运行标识，本条节点结果所属的运行 ID'],
  status: ['处理状态', '处理状态，具体枚举或含义由对应接口决定'],
  output: ['输出结果', '输出结果，未产生输出时为 null，键值由节点或流程定义决定'],
  usage: ['令牌用量', '令牌用量，模型提供方返回的输入、输出等 Token 统计，可为空'],
  errorCode: ['失败代码', '失败代码，没有错误时为 null'],
  startedAt: ['开始时间', '开始时间，尚未开始时为 null'],
  finishedAt: ['结束时间', '结束时间，尚未结束时为 null'],
  cancelRequested: ['取消标记', '取消标记，是否已收到取消请求'],
  lastSequence: ['事件序号', '事件序号，本次运行已持久化的最新事件序号'],
  workerId: ['执行器标识', '执行器标识，负责本次运行的 Worker，可为空'],
  leaseExpiresAt: ['租约到期时间', '租约到期时间，执行器租约的失效时间，可为空'],
  data: ['业务数据', '业务数据，响应的主体内容'],
  services: ['依赖状态', '依赖状态，列出数据库、向量库和 Worker 的就绪情况'],
  postgres: ['数据库状态', '数据库状态，true 表示 PostgreSQL 就绪'],
  qdrant: ['向量库状态', '向量库状态，true 表示 Qdrant 就绪'],
  worker: ['后台状态', '后台状态，true 表示存在有效的 Worker 心跳'],
  valid: ['是否有效', '是否有效，工作流是否通过服务端图语义校验'],
  issues: ['校验问题', '校验问题，错误与提示的列表'],
  configured: ['是否已配置', '是否已配置，服务端是否具有可用的模型连接配置'],
  models: ['可用模型', '可用模型，服务端配置的模型标识列表'],
  page: ['分页信息', '分页信息，包含是否还有下一页及下一页游标'],
  nextCursor: ['后续游标', '后续游标，下一页查询使用，没有下一页时为 null'],
  hasMore: ['是否有后页', '是否有后页，true 表示可以继续分页'],
  search: ['搜索关键词', '搜索关键词，对应用名称进行过滤，最多 60 字符'],
  archived: ['归档筛选', '归档筛选，true 查询已归档应用，false 查询正常应用'],
  limit: ['每页数量', '每页数量，1–100 之间的整数，默认为 20'],
  cursor: ['分页游标', '分页游标，使用上一页响应返回的 nextCursor'],
  after: ['回放游标', '回放游标，仅接收此序号之后的运行事件，默认从 0 开始'],
}
const schemaNotes = {
  ChunkPage: ['切片分页', '按当前有效索引代次和切片编号分页'],
  KnowledgeBase: ['知识库配置', '知识库所属空间和不可变嵌入配置'],
  KnowledgeDocument: ['知识文档', '文档状态和索引代次，不返回原文'],
  KnowledgeHit: ['检索片段', '检索命中的原文、来源和相似度'],
  CreateKnowledge: ['创建知识库', '指定名称、嵌入连接、模型与维度，创建后配置不可变'],
  SearchKnowledge: ['检索请求', '在当前空间知识库内进行向量检索'],
  Publish: ['发布请求', '发布已保存草稿，必须匹配当前修订号'],
  PublishedRun: ['成员运行请求', '固定当前发布版本提交输入'],
  Invoke: ['业务调用请求', '模型与流程来自密钥绑定版本，不能从请求覆盖'],
  CreateAppKey: ['签发密钥请求', '仅管理员可签发固定版本密钥'],
  CreateConnection: ['创建模型连接', '创建工作空间连接，密钥仅写入'],
  UpdateConnection: ['修改模型连接', '省略密钥保留原值，可启停连接'],
  TestConnection: ['连接测试请求', '实际调用所选模型一次'],
  Login: ['登录请求', '邮箱 + 密码登录，成功后返回访问令牌'],
  Register: ['注册请求', '注册账号并创建个人工作空间，成功后自动登录'],
  CreateApp: ['创建应用请求', '在指定工作空间创建工作流应用及初始草稿'],
  UpdateApp: ['更新应用请求', '修改应用名称或描述，不修改工作流草稿'],
  DraftSave: ['保存草稿请求', '保存指定版本的流程定义，需同时提供 If-Match'],
  Definition: ['工作流定义', '工作流的节点与连线结构，业务图约束由服务端继续校验'],
  RunInput: ['运行请求', '按最新草稿修订号创建运行，并传入开始节点的变量值'],
  Error: ['错误响应', '统一错误响应，包含错误代码、说明和请求标识'],
  User: ['用户信息', '当前用户的公开身份信息，不包含密码及密码摘要'],
  AuthResult: ['认证结果', '登录或注册成功后的用户信息与访问令牌'],
  Workspace: ['工作空间', '用户可访问的工作空间及其成员角色'],
  App: ['应用信息', '工作流应用的基本资料、所属空间和创建归档时间'],
  Draft: ['工作流草稿', '保存的工作流定义、协议版本和修订号'],
  Issue: ['校验问题', '工作流图语义校验发现的错误或提示'],
  NodeRun: ['节点运行结果', '单个节点的执行状态、输出、错误和用量'],
  Run: ['运行记录', '工作流执行快照、状态、输出及执行器租约信息'],
  ListApps: ['应用列表参数', '应用列表的搜索、归档筛选与游标分页参数'],
  EventCursor: ['事件回放参数', '运行事件流的回放起点参数'],
  ChunkPage: ['切片分页参数', '文档有效切片的分页参数，按切片编号升序'],
}
// Qualified overrides cover short/ambiguous labels that cannot be safely derived by truncation.
const fieldOverrides = {
  'CreateKnowledge.dimensions': ['向量维度', '向量维度，必须与模型输出一致，1-8192'],
  'ChunkPage.limit': ['每页切片数', '每页切片数，默认 20，最多 50'],
  'ChunkPage.cursor': [
    '切片游标',
    '切片游标，使用上一页响应返回的 nextCursor；格式为有效代次与切片序号',
  ],
  'Login.password': ['登录密码', '登录密码，1–256 字符'],
  'Register.password': ['注册密码', '注册密码，12–128 字符'],
  'Register.name': ['用户昵称', '用户昵称，2–40 字符，首尾空白自动去除'],
  'Definition.name': ['变量名称', '变量名称，最多 100 字符，按变量命名约束校验'],
  'Definition.type': ['变量类型', '变量类型，text、number 或 boolean'],
  'Definition.id': ['元素标识', '元素标识，节点或连线的唯一 ID，1–100 字符'],
  'DraftSave.name': ['变量名称', '变量名称，最多 100 字符，按变量命名约束校验'],
  'DraftSave.type': ['变量类型', '变量类型，text、number 或 boolean'],
  'DraftSave.id': ['元素标识', '元素标识，节点或连线的唯一 ID，1–100 字符'],
}
const documented = (schema, title, description) => ({
  ...(schema.$ref ? { allOf: [schema] } : schema),
  title,
  description,
})
const obj = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties: Object.fromEntries(
    Object.entries(properties).map(([name, schema]) => {
      const note = fieldNotes[name]
      if (!note) throw new Error('Missing response field documentation: ' + name)
      return [name, documented(schema, schema.title ?? note[0], schema.description ?? note[1])]
    }),
  ),
  required,
})
const array = (items) => ({ type: 'array', items })
function addSchemaMetadata(schema, note, modelName) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema) || schema.$ref) return schema
  schema.description ||= note[1]
  if (!schema.title) {
    const candidate = schema.description
      .split(/[，：；]/u)[0]
      .trim()
      .slice(0, 8)
    schema.title =
      candidate.length >= 2 && /^[\p{Script=Han}]{2,8}$/u.test(candidate) ? candidate : note[0]
  }
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    const fieldNote = fieldOverrides[`${modelName}.${key}`] ?? fieldNotes[key]
    if (!fieldNote) throw new Error(`Missing request field documentation: ${modelName}.${key}`)
    addSchemaMetadata(child, fieldNote, modelName)
    if (fieldOverrides[`${modelName}.${key}`] && !child.$ref) child.title = fieldNote[0]
  }
  if (schema.items)
    addSchemaMetadata(
      schema.items,
      [note[0].slice(0, 6) + '条目', note[1] + '；此处定义列表元素结构'],
      modelName,
    )
  if (typeof schema.additionalProperties === 'object')
    addSchemaMetadata(
      schema.additionalProperties,
      ['映射数值', note[1] + '；此处定义动态键对应的值'],
      modelName,
    )
  for (const kind of ['anyOf', 'oneOf', 'allOf'])
    for (const child of schema[kind] ?? []) addSchemaMetadata(child, note, modelName)
  return schema
}
const converted = (schema, name) =>
  addSchemaMetadata(
    zodToJsonSchema(schema, { target: 'openApi3', $refStrategy: 'none', effectStrategy: 'input' }),
    schemaNotes[name],
    name,
  )
const bodySources = {
  CreateKnowledge: knowledge.createKnowledgeSchema,
  SearchKnowledge: knowledge.searchKnowledgeSchema,
  Publish: publications.publishSchema,
  PublishedRun: publications.publishedRunSchema,
  Invoke: publications.invokeSchema,
  CreateAppKey: publications.createKeySchema,
  CreateConnection: models.createConnectionSchema,
  UpdateConnection: models.updateConnectionSchema,
  TestConnection: models.testConnectionSchema,
  Login: auth.loginSchema,
  Register: auth.registerSchema,
  CreateApp: apps.createAppSchema,
  UpdateApp: apps.updateAppSchema,
  DraftSave: workflows.draftSchema,
  Definition: protocol.definitionSchema,
  RunInput: runs.runInputSchema,
}
const components = {
  KnowledgeBase: obj({
    id: str(),
    workspaceId: str(),
    name: documented(str(), '知识库名称', '知识库显示名称，1–60 字符'),
    provider: { type: 'string', enum: ['openai', 'ollama'] },
    connectionId: documented(
      { ...str(), nullable: true },
      '嵌入连接',
      '云端嵌入模型连接 ID；本地 Ollama 为 null',
    ),
    model: str(),
    dimensions: integer(),
    createdAt: date(),
  }),
  KnowledgeDocument: obj({
    id: str(),
    knowledgeBaseId: str(),
    name: str(),
    checksum: str(),
    status: str(),
    activeGeneration: { ...str(), nullable: true },
    processingGeneration: { ...str(), nullable: true },
    leaseExpiresAt: { ...date(), nullable: true },
    errorCode: { ...str(), nullable: true },
    deletedAt: { ...date(), nullable: true },
    createdAt: date(),
  }),
  KnowledgeHit: obj({
    id: str(),
    documentId: str(),
    documentName: str(),
    content: str(),
    startLine: integer(),
    endLine: integer(),
    score: { type: 'number' },
  }),

  ...Object.fromEntries(
    Object.entries(bodySources).map(([key, schema]) => [key, converted(schema, key)]),
  ),
  Error: obj({ error: obj({ code: str(), message: str() }), requestId: str() }),
  User: obj({
    id: documented(str(), '用户标识', '用户标识，账号的唯一 ID'),
    email: { type: 'string', format: 'email' },
    name: documented(str(), '用户昵称', '用户昵称，账号的显示名称'),
  }),
  AuthResult: obj({
    user: ref('User'),
    accessToken: str(),
    tokenType: { type: 'string', enum: ['Bearer'] },
    expiresIn: integer(),
  }),
  Workspace: obj({
    id: documented(str(), '空间标识', '空间标识，工作空间的唯一 ID'),
    name: documented(str(), '空间名称', '空间名称，工作空间的显示名称'),
    role: str(),
  }),
  App: obj({
    id: documented(str(), '应用标识', '应用标识，应用的唯一 ID'),
    workspaceId: str(),
    name: str(),
    description: str(),
    type: { type: 'string', enum: ['workflow'] },
    createdById: str(),
    createdAt: date(),
    updatedAt: date(),
    archivedAt: { ...date(), nullable: true },
    publishedReleaseId: { ...str(), nullable: true },
  }),
  Draft: obj({
    definition: ref('Definition'),
    schemaVersion: { type: 'integer', enum: [1] },
    revision: integer(),
    updatedAt: date(),
  }),
  Issue: obj(
    {
      level: { type: 'string', enum: ['error', 'info'] },
      code: str(),
      message: str(),
      nodeId: str(),
      edgeId: str(),
      path: str(),
    },
    ['level', 'code', 'message'],
  ),
  NodeRun: obj({
    runId: str(),
    nodeId: str(),
    status: documented(
      str(),
      '节点运行状态',
      '节点运行状态，表示节点执行进度；未执行的节点可能没有结果记录',
    ),
    output: { type: 'object', nullable: true, additionalProperties: true },
    usage: { type: 'object', nullable: true, additionalProperties: true },
    errorCode: { ...str(), nullable: true },
    startedAt: { ...date(), nullable: true },
    finishedAt: { ...date(), nullable: true },
  }),
  Run: obj({
    conversationId: { ...str(), nullable: true },
    id: documented(str(), '运行标识', '运行标识，本次工作流执行的唯一标识'),
    releaseId: { ...str(), nullable: true },
    apiKeyId: { ...str(), nullable: true },
    source: { type: 'string', enum: ['draft', 'published', 'api'] },
    workspaceId: str(),
    appId: str(),
    createdById: str(),
    revision: integer(),
    definition: ref('Definition'),
    inputs: { type: 'object', additionalProperties: true },
    output: { type: 'object', additionalProperties: true, nullable: true },
    status: documented(
      { type: 'string', enum: ['queued', 'running', 'succeeded', 'failed', 'cancelled'] },
      '运行状态',
      '运行状态，queued 排队中，running 执行中，succeeded 成功，failed 失败，cancelled 已取消',
    ),
    errorCode: { ...str(), nullable: true },
    cancelRequested: { type: 'boolean' },
    lastSequence: integer(),
    workerId: { ...str(), nullable: true },
    leaseExpiresAt: { ...date(), nullable: true },
    createdAt: date(),
    startedAt: { ...date(), nullable: true },
    finishedAt: { ...date(), nullable: true },
  }),
}
for (const [name, schema] of Object.entries(components)) {
  const note = schemaNotes[name]
  if (!note) throw new Error('Missing model documentation: ' + name)
  schema.title = note[0]
  schema.description = note[1]
  addSchemaMetadata(schema, note, name)
}
const bodies = {
  ['POST ' + W + '/knowledge-bases']: 'CreateKnowledge',
  ['POST ' + W + '/knowledge-bases/:knowledgeBaseId/search']: 'SearchKnowledge',
  ['POST ' + R + '/releases']: 'Publish',
  ['POST ' + R + '/published/runs']: 'PublishedRun',
  ['POST ' + R + '/api-keys']: 'CreateAppKey',
  ['POST invoke/apps/:appId/runs']: 'Invoke',
  ['POST ' + W + '/model-connections']: 'CreateConnection',
  ['PATCH ' + W + '/model-connections/:connectionId']: 'UpdateConnection',
  ['POST ' + W + '/model-connections/:connectionId/test']: 'TestConnection',
  'POST auth/login': 'Login',
  'POST auth/register': 'Register',
  ['POST ' + A]: 'CreateApp',
  ['PATCH ' + R]: 'UpdateApp',
  ['PUT ' + D]: 'DraftSave',
  ['POST ' + R + '/workflow/validate']: 'Definition',
  ['POST ' + J]: 'RunInput',
}
const releaseInfo = obj({
  id: str(),
  version: integer(),
  sourceRevision: integer(),
  schemaVersion: integer(),
  createdAt: date(),
})
const consumerRun = obj({
  conversationId: { ...str(), nullable: true },
  id: str(),
  releaseId: { ...str(), nullable: true },
  source: str(),
  status: str(),
  inputs: { type: 'object', additionalProperties: true },
  output: { type: 'object', additionalProperties: true, nullable: true },
  errorCode: { ...str(), nullable: true },
  createdAt: date(),
  startedAt: { ...date(), nullable: true },
  finishedAt: { ...date(), nullable: true },
})
const keyProperties = {
  id: str(),
  name: str(),
  prefix: str(),
  releaseId: str(),
  expiresAt: date(),
  revokedAt: { ...date(), nullable: true },
  rateLimitPerMinute: integer(),
  lastUsedAt: { ...date(), nullable: true },
  createdAt: date(),
}
const progress = obj({
  chapter: str(),
  status: {
    title: '学习状态',
    description: '未开始、学习中、已掌握或待复习',
    type: 'string',
    enum: ['new', 'learning', 'mastered', 'review'],
  },
  updatedAt: date(),
})
const noteFields = {
  title: { ...str(), minLength: 1, maxLength: 120 },
  content: { ...str(), title: '笔记内容', description: '本人填写的纯文本', maxLength: 50000 },
}
const noteRow = obj({
  ...noteFields,
  id: str(),
  userId: str(),
  chapter: str(),
  createdAt: date(),
  updatedAt: date(),
})
const learningInputs = {
  'PUT learning/progress/:chapter': obj({ status: progress.properties.status }),
  'POST learning/chapters/:chapter/notes': obj(noteFields),
  'PUT learning/chapters/:chapter/notes/:id': obj(noteFields),
}
const successData = {
  'GET learning/notes': array(noteRow),
  'GET learning/progress': array(progress),
  'PUT learning/progress/:chapter': progress,
  'GET learning/chapters/:chapter/notes': array(noteRow),
  'POST learning/chapters/:chapter/notes': noteRow,
  'PUT learning/chapters/:chapter/notes/:id': noteRow,
  'DELETE learning/chapters/:chapter/notes/:id': obj({ deleted: { type: 'boolean' } }),
  ['GET ' + W + '/knowledge-bases']: array(ref('KnowledgeBase')),
  ['POST ' + W + '/knowledge-bases']: ref('KnowledgeBase'),
  ['GET ' + W + '/knowledge-bases/:knowledgeBaseId/documents']: array({
    allOf: [ref('KnowledgeDocument'), obj({ chunkCount: integer() })],
  }),
  ['POST ' + W + '/knowledge-bases/:knowledgeBaseId/documents']: ref('KnowledgeDocument'),
  ['GET ' + W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/source']: obj({
    id: str(),
    name: str(),
    source: str(),
  }),
  ['GET ' + W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/chunks']: obj({
    items: array(
      obj({
        id: str(),
        documentId: str(),
        generation: str(),
        ordinal: integer(),
        content: str(),
        startLine: integer(),
        endLine: integer(),
      }),
    ),
    nextCursor: { ...str(), nullable: true },
  }),
  ['POST ' + W + '/knowledge-bases/:knowledgeBaseId/search']: array(ref('KnowledgeHit')),
  ['POST ' + W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId/retry']: obj({
    accepted: { type: 'boolean' },
  }),
  ['DELETE ' + W + '/knowledge-bases/:knowledgeBaseId/documents/:documentId']: obj({
    accepted: { type: 'boolean' },
  }),

  ['GET ' + R + '/releases']: obj({
    publishedReleaseId: { ...str(), nullable: true },
    releases: array(releaseInfo),
  }),
  ['POST ' + R + '/releases']: releaseInfo,
  ['GET ' + R + '/published']: obj({
    appId: str(),
    name: str(),
    description: str(),
    releaseId: str(),
    version: integer(),
    inputs: array(
      obj({
        name: str(),
        type: { type: 'string', enum: ['text', 'number', 'boolean'] },
        required: { type: 'boolean' },
      }),
    ),
    outputs: array(obj({ name: str(), type: str() })),
  }),
  ['POST ' + R + '/published/runs']: consumerRun,
  ['GET ' + R + '/published/runs']: array(consumerRun),
  ['GET ' + R + '/published/runs/:runId']: consumerRun,
  ['GET ' + R + '/api-keys']: array(obj(keyProperties)),
  ['POST ' + R + '/api-keys/:keyId/reveal']: obj({ apiKey: str() }),
  ['POST ' + R + '/api-keys']: obj({
    ...keyProperties,
    apiKey: documented(
      str(),
      '应用调用密钥',
      '签发时返回；新密钥可通过管理员 reveal 接口再次获取，列表不返回原值',
    ),
  }),
  ['POST invoke/apps/:appId/runs']: consumerRun,
  ['GET invoke/apps/:appId/runs/:runId']: consumerRun,
  ['GET ' + W + '/model-connections']: array(
    obj({
      id: str(),
      workspaceId: str(),
      name: str(),
      baseUrl: str(),
      models: array(str()),
      enabled: { type: 'boolean' },
      keyConfigured: { type: 'boolean' },
      keyMask: str(),
      apiProtocol: { type: 'string', enum: ['chat_completions', 'responses'] },
      tokenParameter: str(),
      disableThinking: { type: 'boolean' },
      createdAt: date(),
      updatedAt: date(),
    }),
  ),
  ['POST ' + W + '/model-connections']: obj({
    id: str(),
    workspaceId: str(),
    name: str(),
    baseUrl: str(),
    models: array(str()),
    enabled: { type: 'boolean' },
    keyConfigured: { type: 'boolean' },
    keyMask: str(),
    apiProtocol: { type: 'string', enum: ['chat_completions', 'responses'] },
    tokenParameter: str(),
    disableThinking: { type: 'boolean' },
    createdAt: date(),
    updatedAt: date(),
  }),
  ['PATCH ' + W + '/model-connections/:connectionId']: obj({
    id: str(),
    workspaceId: str(),
    name: str(),
    baseUrl: str(),
    models: array(str()),
    enabled: { type: 'boolean' },
    keyConfigured: { type: 'boolean' },
    keyMask: str(),
    apiProtocol: { type: 'string', enum: ['chat_completions', 'responses'] },
    tokenParameter: str(),
    disableThinking: { type: 'boolean' },
    createdAt: date(),
    updatedAt: date(),
  }),
  ['POST ' + W + '/model-connections/:connectionId/test']: obj(
    { ok: { type: 'boolean' }, model: str(), durationMs: integer(), errorCode: str() },
    ['ok', 'model', 'durationMs'],
  ),
  'GET health/live': obj({
    status: documented(str(), '存活状态', '存活状态，服务正常响应时为 alive'),
  }),
  'GET health/ready': obj({
    status: documented(str(), '就绪状态', '就绪状态，全部依赖就绪时为 ready，否则为 degraded'),
    services: obj({
      postgres: { type: 'boolean' },
      qdrant: { type: 'boolean' },
      worker: { type: 'boolean' },
    }),
  }),
  'POST auth/login': ref('AuthResult'),
  'POST auth/register': ref('AuthResult'),
  'GET auth/me': obj({ user: ref('User') }),
  'GET workspaces': array(ref('Workspace')),
  'GET workspaces/:id': ref('Workspace'),
  ['POST ' + A]: ref('App'),
  ['GET ' + R]: ref('App'),
  ['PATCH ' + R]: ref('App'),
  ['POST ' + R + '/restore']: ref('App'),
  ['GET ' + D]: ref('Draft'),
  ['PUT ' + D]: ref('Draft'),
  ['POST ' + R + '/workflow/validate']: obj({
    valid: { type: 'boolean' },
    issues: array(ref('Issue')),
  }),
  ['GET ' + W + '/models']: obj({
    localModels: array(str()),
    configured: { type: 'boolean' },
    legacyConfigured: { type: 'boolean' },
    models: array(str()),
    connections: array(
      obj({
        connectionId: str(),
        connectionName: str(),
        apiProtocol: { type: 'string', enum: ['chat_completions', 'responses'] },
        model: str(),
      }),
    ),
  }),
  ['POST ' + J]: ref('Run'),
  ['GET ' + J]: array(
    obj({
      id: str(),
      status: str(),
      errorCode: { ...str(), nullable: true },
      revision: integer(),
      createdAt: date(),
      startedAt: { ...date(), nullable: true },
      finishedAt: { ...date(), nullable: true },
    }),
  ),
  ['GET ' + J + '/:runId']: { allOf: [ref('Run'), obj({ nodes: array(ref('NodeRun')) })] },
  ['POST ' + J + '/:runId/cancel']: ref('Run'),
}
const examples = {
  ['POST ' + R + '/releases']: { revision: 2 },
  ['POST ' + R + '/published/runs']: { releaseId: '{{releaseId}}', inputs: { query: '你好' } },
  ['POST ' + R + '/api-keys']: {
    name: '业务系统',
    releaseId: '{{releaseId}}',
    expiresInDays: 90,
    rateLimitPerMinute: 20,
  },
  ['POST invoke/apps/:appId/runs']: { inputs: { query: '你好' } },
  'POST auth/login': { email: 'demo@example.com', password: '请填写自己的密码' },
  'POST auth/register': {
    name: '演示用户',
    email: 'demo@example.com',
    password: '请设置至少12个字符的密码',
  },
  ['POST ' + A]: { name: '测试工作流', description: '演示', type: 'workflow' },
  ['PATCH ' + R]: { name: '修改后的名称', description: '说明' },
  ['PUT ' + D]: { schemaVersion: 1, definition: protocol.initialDefinition() },
  ['POST ' + R + '/workflow/validate']: protocol.initialDefinition(),
  ['POST ' + J]: { revision: 1, inputs: { query: '你好，请用三句话介绍工作流' } },
}
function queryParameters(schema, name) {
  const convertedSchema = converted(schema, name)
  return Object.entries(convertedSchema.properties ?? {}).map(([name, value]) => ({
    name,
    in: 'query',
    required: (convertedSchema.required ?? []).includes(name),
    schema: value,
    description: value.description,
  }))
}
function successCode(method, path) {
  if (path.startsWith(W + '/knowledge-bases')) {
    if (method === 'POST' && (path.endsWith('/documents') || path.endsWith('/retry'))) return '202'
    if (method === 'POST' && path.endsWith('/knowledge-bases')) return '201'
    return '200'
  }
  if (path.startsWith('learning/')) return method === 'POST' ? '201' : '200'
  if (method === 'DELETE' || path === 'auth/logout') return '204'
  if (
    method === 'POST' &&
    (path === A ||
      path === 'auth/register' ||
      path === W + '/model-connections' ||
      path === R + '/releases' ||
      path === R + '/api-keys')
  )
    return '201'
  if (
    method === 'POST' &&
    (path === J || path === R + '/published/runs' || path === 'invoke/apps/:appId/runs')
  )
    return '202'
  return '200'
}
function operation(api) {
  const path = api.path.replace('/api/v1/', ''),
    key = api.method + ' ' + path,
    isPublic = path.startsWith('health/') || ['auth/login', 'auth/register'].includes(path),
    code = successCode(api.method, path)
  const parameters = [...path.matchAll(/:(\w+)/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: { type: 'string', default: `{{${name}}}` },
    example: `{{${name}}}`,
    description: `导入 Apifox 后自动读取环境变量 {{${name}}}；未配置该变量时再用实际资源 ID 替换`,
  }))
  if (api.method === 'GET' && [R + '/published/runs', 'learning/notes'].includes(path))
    parameters.push({
      name: path === 'learning/notes' ? 'search' : 'conversationId',
      in: 'query',
      required: false,
      schema: { type: 'string' },
      description: api.request,
    })
  if (api.method === 'GET' && path === A)
    parameters.push(...queryParameters(apps.listAppsSchema, 'ListApps'))
  if (path.endsWith('/documents/:documentId/chunks'))
    parameters.push(...queryParameters(knowledge.chunkPageSchema, 'ChunkPage'))
  if (path.endsWith('/events'))
    parameters.push(...queryParameters(runs.eventCursorSchema, 'EventCursor'))
  if (api.method === 'PUT' && path === D)
    parameters.push({
      name: 'If-Match',
      in: 'header',
      required: true,
      schema: str(),
      example: '"1"',
      description: '将读取草稿响应中的 ETag 原样带入，包含双引号；缺少 428，过期 412',
    })
  let responseSchema = obj({
    data: successData[key] ?? { type: 'object', additionalProperties: true },
    requestId: str(),
  })
  if (api.method === 'GET' && path === A)
    responseSchema = obj({
      data: array(ref('App')),
      page: obj({ nextCursor: { ...str(), nullable: true }, hasMore: { type: 'boolean' } }),
      requestId: str(),
    })
  let success = { description: code === '204' ? '成功，无响应体' : '成功；' + api.response }
  if (code !== '204')
    success.content = path.endsWith('/events')
      ? {
          'text/event-stream': {
            schema: str(),
            example:
              'id: 1\nevent: node\ndata: {"nodeId":"start","status":"running"}\n\nevent: complete\ndata: {"status":"succeeded","errorCode":null}\n\n',
          },
        }
      : { 'application/json': { schema: responseSchema } }
  if (path === D)
    success.headers = {
      ETag: { description: '修订号，原样传入下次保存的 If-Match', schema: str(), example: '"1"' },
    }
  const errorCodes = new Set(['400', ...(!isPublic ? ['401', '403', '404'] : [])])
  if (['auth/login', 'auth/register'].includes(path)) errorCodes.add('429')
  if (path === 'auth/login') errorCodes.add('401')
  if (path === 'auth/register') errorCodes.add('403')
  if (path === 'auth/register' || path.includes('/apps/')) errorCodes.add('409')
  if (path.endsWith('/documents/:documentId/chunks')) errorCodes.add('409')
  if (path === 'health/ready') errorCodes.add('503')
  if (api.method === 'PUT' && path === D) {
    errorCodes.add('428')
    errorCodes.add('412')
  }
  if (api.method === 'POST' && path === J) {
    errorCodes.add('412')
    errorCodes.add('429')
  }
  if (api.phase === 5) {
    errorCodes.add('409')
    errorCodes.add('429')
    if (api.method === 'POST') errorCodes.add('412')
  }
  const errors = Object.fromEntries(
    [...errorCodes].map((status) => [
      status,
      {
        description:
          status === '503'
            ? '依赖未就绪（返回健康状态）'
            : '失败；业务错误见接口说明与统一 error.code',
        content: {
          'application/json': {
            schema:
              status === '503'
                ? obj({ data: successData['GET health/ready'], requestId: str() })
                : ref('Error'),
          },
        },
      },
    ]),
  )
  const body = bodies[key]
  const upload = api.method === 'POST' && path === W + '/knowledge-bases/:knowledgeBaseId/documents'
  return {
    tags: [phases.find((p) => p.number === api.phase).label],
    operationId: api.method.toLowerCase() + '_' + path.replaceAll(':', '').replaceAll('/', '_'),
    summary: api.title,
    description: `【第${api.phase}期新增】${api.auth}。${api.request}。${api.response}。图校验、变量依赖及权限校验以服务端为准。`,
    security: isPublic
      ? []
      : path.startsWith('invoke/')
        ? [{ AppApiKeyAuth: [] }]
        : [{ BearerAuth: [] }],
    parameters,
    ...(upload
      ? {
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['file'],
                  properties: {
                    file: {
                      type: 'string',
                      format: 'binary',
                      title: '上传文件',
                      description: 'UTF-8 TXT 或 Markdown，最大 256 KiB',
                    },
                  },
                },
              },
            },
          },
        }
      : {}),
    ...(learningInputs[key]
      ? {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: learningInputs[key] } },
          },
        }
      : {}),
    ...(body
      ? {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: ref(body), example: examples[key] } },
          },
        }
      : {}),
    responses: { [code]: success, ...errors },
  }
}
export function openApiDocument(apis, phase) {
  const selected = phase ? apis.filter((a) => a.phase === phase.number) : apis,
    paths = {}
  for (const api of selected)
    (paths[api.openapiPath] ??= {})[api.method.toLowerCase()] = operation(api)
  return {
    openapi: '3.0.3',
    info: {
      title: '织流 AI · ' + (phase?.label ?? '全量接口（按阶段分组）'),
      version: '1.0.0',
      description:
        '从控制器与请求校验定义生成。各期文件仅含本期新增端点；JWT 登录复用一期。Apifox 导入后用实际 workspaceId/appId/runId 替换路径参数，不含任何真实密钥。',
    },
    servers: [
      { url: 'http://localhost:4300', description: '通过开发前端代理调用 API' },
      { url: 'http://127.0.0.1:4301', description: '直接调用本机 API' },
    ],
    tags: (phase ? [phase] : phases).map((p) => ({ name: p.label, description: p.description })),
    paths,
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        AppApiKeyAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'App API Key',
          description: '签发时返回的 zlk_ 开头密钥，不是登录 JWT',
        },
      },
      schemas: components,
    },
  }
}
