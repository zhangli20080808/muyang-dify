import { enrichApis, phases, openApiDocument } from './api-catalog.mjs'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import database from '../packages/database/src/index.ts'
const { entities, getMetadataArgsStorage } = database
const metadata = getMetadataArgsStorage()
const controllerFiles = readdirSync('apps/api/src', { recursive: true })
  .filter((path) => path.endsWith('.controller.ts'))
  .sort()
const controller = controllerFiles
  .map((path) => readFileSync('apps/api/src/' + path, 'utf8'))
  .join('\n')
const descriptions = {
 WorkflowRelease:['发布版本','不可变定义快照与应用内版本号，数据库触发器禁止更新。'],
 AppApiKey:['应用调用密钥','固定版本、SHA-256摘要、有效期、撤销状态与数据库原子限流窗口。'],
 ModelConnection:['模型连接','空间内 OpenAI 兼容连接；密钥 AES-256-GCM 加密，普通查询隐藏密文。'],
  WorkflowRun: ['工作流运行', '不可变流程快照、持久任务状态、输入输出与归属权限。'],
  WorkflowNodeRun: ['节点执行', '运行内的节点状态、输出、错误与 Token 用量。'],
  WorkflowRunEvent: ['运行事件', '递增序号的持久 SSE 事件，支持游标回放。'],
  App: ['工作流应用', '空间内应用资料与归档状态。'],
  WorkflowDraft: ['工作流草稿', 'JSONB 流程定义与原子递增修订号，每个应用一份。'],
  User: ['用户账号', '保存邮箱、昵称和密码摘要；不保存明文密码。'],
  Session: ['登录会话', '保存 JWT 摘要和过期时间，注销时删除记录以撤销令牌。'],
  Workspace: ['工作空间', '隔离不同用户与团队的资源。注册时创建个人空间。'],
  WorkspaceMember: ['空间成员', '连接用户与工作空间，记录 owner 等角色。'],
  WorkerHeartbeat: ['后台进程心跳', '用于判断 Worker 是否存活；任务状态见 WorkflowRun。'],
}
const tables = entities.map((target) => {
  const name = target.name
  return {
    name,
    title: descriptions[name]?.[0] ?? name,
    description: descriptions[name]?.[1] ?? '',
    constraints: metadata.indices
      .filter((x) => x.target === target)
      .map((x) => `${x.unique ? 'UNIQUE ' : ''}${x.name ?? ''}`),
    fields: [
      ...metadata.columns
        .filter((x) => x.target === target)
        .map((x) => ({
          name: x.propertyName,
          type: String(x.options.type),
          attributes: [
            x.options.primary ? 'PRIMARY KEY' : '',
            x.options.nullable ? 'NULL' : 'NOT NULL',
            x.options.default === undefined ? '' : `DEFAULT ${x.options.default}`,
            x.mode === 'updateDate' ? '自动更新时间' : '',
          ]
            .filter(Boolean)
            .join(' '),
          relation: false,
        })),
      ...metadata.relations
        .filter((x) => x.target === target)
        .map((x) => ({
          name: x.propertyName,
          type: x.relationType,
          attributes: '关系映射',
          relation: true,
        })),
    ],
  }
})
const endpoints = {
  'health/live': ['存活探测', '无需登录', '无', '200：服务存活'],
  'health/ready': [
    '依赖就绪检查',
    '无需登录',
    '无',
    '200：全部就绪；503：数据库、向量库或 Worker 未就绪',
  ],
  'auth/login': [
    '登录',
    '无需登录；IP 限速',
    '{ email, password }',
    '200：用户和 Bearer JWT，expiresIn=31536000（365 天）；400：参数错误；401：账号或密码错误；429：限速',
  ],
  'auth/register': [
    '注册并自动登录',
    '无需登录；IP 限速',
    '{ name, email, password }',
    '201：用户和 Bearer JWT，expiresIn=31536000（365 天）；400：参数错误；409：邮箱重复；429：限速',
  ],
  'auth/me': ['当前身份', 'Bearer JWT', '无', '200：{ user }，不返回新令牌；401：未登录'],
  'auth/logout': ['退出登录', 'Bearer JWT', '无', '204：无响应体，令牌立即失效；401：未登录'],
  workspaces: ['当前用户的空间列表', 'Bearer JWT', '无', '200：[{ id, name, role }]'],
  'workspaces/:id': [
    '工作空间详情',
    'Bearer JWT + 成员权限',
    '路径参数 id',
    '200：空间详情；404：资源不存在或无权访问',
  ],
}
for (const [path, title, request, response] of [
  [
    'workspaces/:workspaceId/apps',
    '应用列表 / 创建',
    'GET: search, archived, limit, cursor；POST: {name,description?,type:"workflow"}',
    'GET 200 游标列表；POST 201 应用与初始草稿',
  ],
  [
    'workspaces/:workspaceId/apps/:appId',
    '应用详情 / 修改 / 归档',
    '路径空间和应用；PATCH: {name?,description?}',
    'GET/PATCH 200；DELETE 204；409 已归档',
  ],
  ['workspaces/:workspaceId/apps/:appId/restore', '恢复应用', '无', '200 应用'],
  [
    'workspaces/:workspaceId/apps/:appId/workflow/draft',
    '读取 / 保存工作流草稿',
    'PUT: {schemaVersion:1,definition} + If-Match',
    '200 草稿 + ETag；428 缺少条件；412 版本冲突；409 已归档',
  ],
  [
    'workspaces/:workspaceId/apps/:appId/workflow/validate',
    '校验流程',
    'definition 完整对象',
    '200 {valid,issues}；400 协议错误',
  ],
])
  endpoints[path] = [
    title,
    'Bearer JWT + 空间成员权限；修改需 owner/admin/editor',
    request,
    response,
  ]
for (const [path, title, request, response] of [
  [
    'workspaces/:workspaceId/models',
    '允许模型目录',
    '无',
    '200 {configured,models}；不返回密钥或服务地址',
  ],
  [
    'workspaces/:workspaceId/apps/:appId/runs',
    '创建 / 最近运行记录',
    'POST {revision,inputs}；GET 无',
    'POST 202；GET 200 最近20条；400 输入/节点；409 模型未配置；412 修订冲突；429 配额',
  ],
  [
    'workspaces/:workspaceId/apps/:appId/runs/:runId',
    '运行详情',
    '无',
    '200 运行及节点；404 归属不符',
  ],
  [
    'workspaces/:workspaceId/apps/:appId/runs/:runId/cancel',
    '取消运行',
    '无',
    '200 当前状态；403 只读角色',
  ],
  [
    'workspaces/:workspaceId/apps/:appId/runs/:runId/events',
    '运行事件流',
    'after=0',
    '200 SSE node/complete/auth_error/error；id 为序号',
  ],
])
  endpoints[path] = [title, 'Bearer JWT + 空间成员；写操作需 owner/admin/editor', request, response]
const rawApis = [...controller.matchAll(/@(Get|Post|Put|Patch|Delete)\('([^']+)'\)/g)].map(
  ([, method, path]) => ({
    method: method.toUpperCase(),
    path: '/api/v1/' + path,
    title: endpoints[path]?.[0] ?? path,
    auth: endpoints[path]?.[1] ?? '待补充',
    request: endpoints[path]?.[2] ?? '',
    response: endpoints[path]?.[3] ?? '',
  }),
)
const apis = enrichApis(rawApis)
const apiPhases = phases.map((phase) => ({
  ...phase,
  count: apis.filter((a) => a.phase === phase.number).length,
  openapiUrl: '/openapi/' + phase.id + '.json',
}))
mkdirSync('apps/web/public/openapi', { recursive: true })
for (const phase of phases)
  writeFileSync(
    'apps/web/public/openapi/' + phase.id + '.json',
    JSON.stringify(openApiDocument(apis, phase), null, 2) + '\n',
  )
writeFileSync(
  'apps/web/public/openapi/all.json',
  JSON.stringify(openApiDocument(apis), null, 2) + '\n',
)
const data = {
  phase5: readFileSync('docs/phases/05-publications.md','utf8'),
  phase4: readFileSync('docs/phases/04-model-management.md','utf8'),
  apiPhases,
  uiUpgrade: readFileSync('docs/phases/03-ui-upgrade.md', 'utf8'),
  phase3: readFileSync('docs/phases/03-workflow-execution.md', 'utf8'),
  phase2: readFileSync('docs/phases/02-apps-workflow-editor.md', 'utf8'),
  schemaSource: 'packages/database/src/entities.ts',
  apiSource: 'apps/api/src/**/*.controller.ts',
  tables,
  apis,
}
mkdirSync('apps/web/src/generated', { recursive: true })
writeFileSync('apps/web/src/generated/development.json', JSON.stringify(data, null, 2) + '\n')
console.log(`Development records generated: ${tables.length} tables, ${apis.length} API endpoints.`)
mkdirSync('docs/api', { recursive: true })
for (const phase of apiPhases) {
  const list = apis.filter((api) => api.phase === phase.number)
  const md =
    `# ${phase.label}：新增 API\n\n${phase.description}\n\n本期新增 ${phase.count} 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300${phase.openapiUrl}。\n\n| 方法 | 路径 | 用途 |\n|---|---|---|\n` +
    list.map((api) => `| ${api.method} | ${api.openapiPath} | ${api.title} |`).join('\n') +
    '\n\n由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。\n'
  writeFileSync('docs/api/' + phase.id + '.md', md)
}
