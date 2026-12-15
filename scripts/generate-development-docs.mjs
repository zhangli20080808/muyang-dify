import { enrichApis, phases, openApiDocument } from './api-catalog.mjs'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import ts from 'typescript'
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
  LearningProgress: ['学习进度', '每个用户的章节状态。'],
  LearningNote: ['学习笔记', '按用户和章节隔离的学习笔记。'],
  KnowledgeBase: ['知识库', '空间隔离的嵌入配置，模型与维度创建后不可变。'],
  KnowledgeDocument: ['知识文档', '保存原文、校验和、入库状态和索引代次，原文默认不选择。'],
  KnowledgeChunk: ['文档分段', '保存带行号的正文，按有效代次参与召回。'],
  WorkflowRelease: ['发布版本', '不可变定义快照与应用内版本号，数据库触发器禁止更新。'],
  AppApiKey: ['应用调用密钥', '固定版本、SHA-256摘要、有效期、撤销状态与数据库原子限流窗口。'],
  ModelConnection: [
    '模型连接',
    '空间内 OpenAI 兼容连接；密钥 AES-256-GCM 加密，普通查询隐藏密文。',
  ],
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
// Phase records state which phase introduced each table and column; entities remain the source
// of truth. Undocumented tables/columns and stale documented ones both fail, like undocumented routes.
const phaseDocs = {
  1: 'docs/phases/01-foundation.md',
  2: 'docs/phases/02-apps-workflow-editor.md',
  3: 'docs/phases/03-workflow-execution.md',
  4: 'docs/phases/04-model-management.md',
  5: 'docs/phases/05-publications.md',
  6: 'docs/phases/06-knowledge.md',
}
const plain = (value) => value.replaceAll('`', '').trim()
function schemaTables(path) {
  const section = readFileSync(path, 'utf8')
    .split(/^## /m)
    .find((part) => part.startsWith('本期新增库表'))
  const tables = []
  let heading = '',
    current
  for (const line of (section ?? '').split('\n')) {
    if (line.startsWith('### ')) heading = plain(line.slice(4))
    if (!line.startsWith('|')) current = undefined
    else {
      const cells = line.split('|').slice(1, -1).map(plain)
      if (cells.some((cell) => cell && !/^-+$/.test(cell))) {
        current ??= { heading, rows: [] }
        if (!tables.includes(current)) tables.push(current)
        current.rows.push(cells)
      }
    }
  }
  return tables
}
const introduced = new Map(),
  changes = [],
  created = new Map()
for (const [number, path] of Object.entries(phaseDocs)) {
  const phase = Number(number)
  for (const { heading, rows } of schemaTables(path)) {
    const [header, ...body] = rows
    if (header.slice(0, 4).join() === '列,类型,说明,约束') {
      if (created.has(heading))
        throw new Error(`表 ${heading} 在多期记录里被重复写成新增表：${path}`)
      created.set(heading, phase)
      for (const [column, , note, rule] of body) {
        if (introduced.has(`${heading}.${column}`))
          throw new Error(`列 ${heading}.${column} 被重复记录为新增：${path}`)
        introduced.set(`${heading}.${column}`, { phase, table: heading, column, note, rule })
      }
    } else if (header.join() === '表,列,变更,说明')
      for (const [table, column, change, note] of body) {
        changes.push({ phase, table, column, change, note })
        if (change.startsWith('新增列'))
          introduced.set(`${table}.${column}`, {
            phase,
            table,
            column,
            note,
            rule: change,
            change,
          })
      }
  }
}
const entityColumns = new Map(
  entities.map((target) => [
    target.name,
    metadata.columns.filter((x) => x.target === target).map((x) => x.propertyName),
  ]),
)
const mismatches = []
for (const [table, columns] of entityColumns) {
  if (!created.has(table)) mismatches.push(`表 ${table} 没有写进任何一期记录的“本期新增库表”`)
  for (const column of columns)
    if (!introduced.has(`${table}.${column}`))
      mismatches.push(
        `列 ${table}.${column} 没有记录引入它的期：写进所在表的新增清单，或某期“已有表的结构变更”（变更以“新增列”开头）`,
      )
}
for (const key of introduced.keys()) {
  const [table, column] = key.split('.')
  if (!entityColumns.get(table)?.includes(column))
    mismatches.push(`列 ${key} 写在阶段记录里，但实体中不存在`)
}
if (mismatches.length)
  throw new Error('阶段记录的库表清单与实体不一致：\n' + mismatches.map((x) => '- ' + x).join('\n'))
const shortLabel = (number) => phases.find((p) => p.number === number)?.label.split(' · ')[0]
const tables = entities
  .map((target) => {
    const name = target.name
    return {
      name,
      title: descriptions[name]?.[0] ?? name,
      description: descriptions[name]?.[1] ?? '',
      phase: created.get(name),
      phaseLabel: shortLabel(created.get(name)),
      alterations: changes.filter((c) => c.table === name),
      constraints: metadata.indices
        .filter((x) => x.target === target)
        .map((x) => `${x.unique ? 'UNIQUE ' : ''}${x.name ?? ''}`),
      fields: [
        ...metadata.columns
          .filter((x) => x.target === target)
          .map((x) => {
            const doc = introduced.get(`${name}.${x.propertyName}`)
            return {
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
              target: '',
              phase: doc?.phase ?? null,
              note: doc?.note ?? '',
              rule: doc?.rule ?? '',
              change: doc?.change ?? '',
            }
          }),
        ...metadata.relations
          .filter((x) => x.target === target)
          .map((x) => {
            const type =
              typeof x.type === 'function' ? (x.type.prototype ? x.type : x.type()) : x.type
            return {
              name: x.propertyName,
              type: x.relationType,
              target: type?.name ?? '',
              attributes: '关系映射',
              relation: true,
              phase: null,
              note: 'ORM 提供的关联对象，不是数据库里的列；真正的外键列见同一张表的字段',
              rule: '',
              change: '',
            }
          }),
      ],
    }
  })
  .sort((a, b) => a.phase - b.phase)
const foreignKeys = tables.flatMap((t) =>
  t.fields
    .filter((f) => !f.relation && /外键 → /.test(f.rule + f.note))
    .map((f) => ({
      from: `${t.name}.${f.name}`,
      to: `${f.rule} ${f.note}`.match(/外键 → (\w+\.\w+)/)[1],
      onDelete: `${f.rule} ${f.note}`.match(/删除时 (CASCADE|RESTRICT)/)?.[1] ?? '',
      phase: f.phase,
    })),
)
const tablePhases = phases
  .map((phase) => ({ number: phase.number, label: shortLabel(phase.number), title: phase.label }))
  .sort((a, b) => a.number - b.number)
  .map((phase) => ({
    ...phase,
    tables: tables.filter((t) => t.phase === phase.number).map((t) => t.name),
    altered: [...new Set(changes.filter((c) => c.phase === phase.number).map((c) => c.table))],
  }))
const endpoints = {
  'learning/progress': ['学习进度', 'Bearer JWT', '无', '按更新时间倒序'],
  'learning/progress/:chapter': [
    '设置学习进度',
    'Bearer JWT',
    '{status: new | learning | review | mastered}',
    '返回更新后的章节状态',
  ],
  'learning/notes': [
    '搜索我的笔记',
    'Bearer JWT',
    'search 可选，最多 160 字符',
    '按标题或正文匹配，最近 100 条',
  ],
  'learning/chapters/:chapter/notes': [
    '章节笔记',
    'Bearer JWT；仅本人',
    'GET 列表或 POST {title,content}',
    '返回本人章节笔记',
  ],
  'learning/chapters/:chapter/notes/:id': [
    '修改或删除笔记',
    'Bearer JWT；仅本人',
    'PUT {title,content} 或 DELETE',
    '返回本人笔记或删除结果',
  ],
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
    'GET: search, archived, limit, cursor；POST: {name,description?,type:"workflow"}（type 必填）',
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
for (const [path, title, request, response] of [
  [
    'workspaces/:workspaceId/knowledge-bases',
    '知识库列表 / 创建',
    'POST {name,connectionId,model,dimensions}',
    'GET 200 列表；POST 201 配置',
  ],
  [
    'workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents',
    '文档列表 / 上传',
    'POST multipart/form-data，file 为 UTF-8 TXT/Markdown，最大 256 KiB',
    'GET 200 文档状态；POST 202 排队入库',
  ],
  [
    'workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents/:documentId/retry',
    '重建 / 重试文档',
    '无请求体，旧有效代次保留',
    '202 已接受；409 排队或处理中',
  ],
  [
    'workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/documents/:documentId',
    '删除文档',
    '无请求体，立即停止召回',
    '200 {accepted:true}，异步清理向量',
  ],
  [
    'workspaces/:workspaceId/knowledge-bases/:knowledgeBaseId/search',
    '检索知识库',
    'POST {query,topK?}，topK 1-10 默认 5',
    '200 片段、文档、行号、相似分数；503 嵌入或检索服务失败',
  ],
])
  endpoints[path] = [title, 'Bearer JWT + 空间成员；写入需 owner/admin/editor', request, response]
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
// Keep learning snippets in step with actual methods and fail if a referenced method moves.
const authMethods = [
  ['AuthRateLimitGuard.canActivate', 'guards/auth-rate-limit.guard.ts'],
  ['LocalAuthGuard.canActivate', 'guards/local-auth.guard.ts'],
  ['LocalStrategy.validate', 'strategies/local.strategy.ts'],
  ['AuthService.validateUser', 'auth.service.ts'],
  ['TokenService.issue', 'token.service.ts'],
  ['AuthService.login', 'auth.service.ts'],
  ['JwtAuthGuard.handleRequest', 'guards/jwt-auth.guard.ts'],
  ['JwtStrategy.validate', 'strategies/jwt.strategy.ts'],
  ['TokenService.validateIdentity', 'token.service.ts'],
]
function learningSnippets(methods, directory = '') {
  return Object.fromEntries(
    methods.map(([key, file]) => {
      const path = directory + file
      const source = ts.createSourceFile(
        path,
        readFileSync(path, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      )
      const [className, methodName] = key.split('.')
      const declaration = source.statements.find(
        (node) => ts.isClassDeclaration(node) && node.name?.text === className,
      )
      const method = declaration?.members.find(
        (node) => ts.isMethodDeclaration(node) && node.name.getText(source) === methodName,
      )
      if (!method) throw new Error('Missing learning method: ' + key)
      return [key, { path, code: method.getText(source).replace(/^ {2}/gm, '') }]
    }),
  )
}
const authSnippets = learningSnippets(authMethods, 'apps/api/src/auth/')
const knowledgeSnippets = learningSnippets([
  ['KnowledgeService.upload', 'apps/api/src/knowledge/knowledge.service.ts'],
  ['KnowledgeStore.runOnce', 'packages/knowledge/src/index.ts'],
  ['KnowledgeStore.search', 'packages/knowledge/src/index.ts'],
  ['KnowledgeStore.context', 'packages/knowledge/src/index.ts'],
])
const featureSnippets = learningSnippets([
  ['StudyService.mark', 'apps/api/src/learning-notes/study.service.ts'],
  ['StudyService.all', 'apps/api/src/learning-notes/study.service.ts'],
  ['AppsService.access', 'apps/api/src/apps/apps.service.ts'],
  ['AppsService.create', 'apps/api/src/apps/apps.service.ts'],
  ['WorkflowsService.get', 'apps/api/src/workflows/workflows.service.ts'],
  ['WorkflowsService.save', 'apps/api/src/workflows/workflows.service.ts'],
  ['RunsService.create', 'apps/api/src/runs/runs.service.ts'],
  ['RunsService.enqueue', 'apps/api/src/runs/runs.service.ts'],
  ['ModelsService.create', 'apps/api/src/models/models.service.ts'],
  ['ModelsService.test', 'apps/api/src/models/models.service.ts'],
  ['PublicationsService.publish', 'apps/api/src/publications/publications.service.ts'],
  ['PublicationsService.createKey', 'apps/api/src/publications/publications.service.ts'],
  ['WorkspacesService.list', 'apps/api/src/workspaces/workspaces.service.ts'],
  ['WorkspacesService.findOne', 'apps/api/src/workspaces/workspaces.service.ts'],
  ['HealthService.ready', 'apps/api/src/health/health.service.ts'],
])
// Index literal API errors by source so search can point readers to the actual failure.
const apiErrors = readdirSync('apps/api/src', { recursive: true })
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
  .sort()
  .flatMap((file) => {
    const path = 'apps/api/src/' + file
    const source = ts.createSourceFile(
      path,
      readFileSync(path, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    )
    const errors = []
    function visit(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'fail'
      ) {
        const [status, code, message] = node.arguments
        if (
          status &&
          code &&
          message &&
          ts.isNumericLiteral(status) &&
          ts.isStringLiteralLike(code) &&
          ts.isStringLiteralLike(message)
        )
          errors.push({ status: Number(status.text), code: code.text, message: message.text, path })
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return errors
  })
const data = {
  editorLearning: readFileSync('apps/web/src/components/workflow/README.md', 'utf8'),
  apiErrors,
  featureLearning: Object.fromEntries(
    [
      'apps',
      'workflows',
      'runs',
      'models',
      'publications',
      'workspaces',
      'health',
      'learning-notes',
    ].map((name) => [name, readFileSync('apps/api/src/' + name + '/README.md', 'utf8')]),
  ),
  authSnippets,
  knowledgeSnippets,
  featureSnippets,
  authLearning: readFileSync('apps/api/src/auth/README.md', 'utf8'),
  knowledgeLearning: readFileSync('apps/api/src/knowledge/README.md', 'utf8'),
  knowledgeUiLearning: readFileSync('apps/web/src/components/knowledge/README.md', 'utf8'),
  phase1: readFileSync(phaseDocs[1], 'utf8'),
  phase6: [
    readFileSync('docs/phases/06-knowledge.md', 'utf8'),
    readFileSync('docs/knowledge-mvp-design.md', 'utf8'),
  ].join('\n\n---\n\n'),
  phase5: readFileSync('docs/phases/05-publications.md', 'utf8'),
  phase4: readFileSync('docs/phases/04-model-management.md', 'utf8'),
  apiPhases,
  uiUpgrade: readFileSync('docs/phases/03-ui-upgrade.md', 'utf8'),
  phase3Plan: readFileSync('docs/phases/03-workflow-execution-plan.md', 'utf8'),
  phase3: readFileSync('docs/phases/03-workflow-execution.md', 'utf8'),
  phase2: readFileSync('docs/phases/02-apps-workflow-editor.md', 'utf8'),
  schemaSource: 'packages/database/src/entities.ts',
  apiSource: 'apps/api/src/**/*.controller.ts',
  tables,
  tablePhases,
  foreignKeys,
  apis,
}
mkdirSync('apps/web/src/generated', { recursive: true })
writeFileSync('apps/web/src/generated/development.json', JSON.stringify(data, null, 2) + '\n')
console.log(
  `Development records generated: ${tables.length} tables (${tablePhases
    .map((p) => `${p.label} ${p.tables.length}`)
    .join('、')}), ${apis.length} API endpoints.`,
)
mkdirSync('docs/api', { recursive: true })
for (const phase of apiPhases) {
  const list = apis.filter((api) => api.phase === phase.number)
  const md =
    `# ${phase.label}：新增 API\n\n${phase.description}\n\n本期新增 ${phase.count} 个接口；只包含增量，不重复前期接口。可导入 http://localhost:4300${phase.openapiUrl}。\n\n| 方法 | 路径 | 用途 |\n|---|---|---|\n` +
    list.map((api) => `| ${api.method} | ${api.openapiPath} | ${api.title} |`).join('\n') +
    '\n\n由控制器和 scripts/api-catalog.mjs 生成，请勿手动修改。请求结构来自 API Zod 校验定义；特殊业务校验以服务端为准。\n'
  writeFileSync('docs/api/' + phase.id + '.md', md)
}

// 仅从指定源码片段生成学习页示例，找不到锚点时让文档构建失败。
const excerpts = {
  editorProvider: [
    'apps/web/src/components/workflow/store/editor-provider.tsx',
    'function EditorProvider(',
  ],
  editorSelector: [
    'apps/web/src/components/workflow/controls/editor-toolbar.tsx',
    'const canUndo = useEditor',
  ],
  editorUpdate: ['apps/web/src/components/workflow/store/editor-store.ts', 'function updateNode('],
  editorDrag: [
    'apps/web/src/components/workflow/canvas/workflow-canvas.tsx',
    'const handleNodesChange =',
  ],
  editorHistory: ['apps/web/src/components/workflow/draft/state.ts', 'push(value:'],
  editorSave: [
    'apps/web/src/components/workflow/draft/session.ts',
    'const activeQueue = new SaveQueue',
  ],

  split: ['packages/knowledge/src/index.ts', 'function splitText('],
  ingest: ['packages/knowledge/src/index.ts', 'async runOnce('],
  retrieve: ['packages/knowledge/src/index.ts', 'async search('],
  generate: ['packages/workflow-engine/src/index.ts', 'const request: ModelRequest'],
  connect: ['apps/api/src/models/models.service.ts', 'async create('],
  question: ['apps/web/src/components/published-app/chat.tsx', 'async function send('],
  citations: ['apps/web/src/components/published-app/chat.tsx', 'function sources('],
  listTurns: ['apps/api/src/publications/publications.service.ts', 'async history('],
  ready: ['apps/api/src/health/health.service.ts', 'async ready('],
  evaluate: ['scripts/evaluate.mjs', 'const cases ='],
  score: ['scripts/evaluate.mjs', 'const cited ='],
  timing: ['scripts/evaluate.mjs', 'const start = Date.now()'],
  version: ['apps/api/src/publications/publications.service.ts', 'async publish('],
  config: ['packages/workflow-schema/src/index.ts', 'function appTemplate('],
  limit: ['apps/worker/src/workflow-runner.ts', 'const previous ='],
  listRuns: ['apps/api/src/runs/runs.service.ts', 'async list('],
  guard: ['apps/api/src/runs/runs.service.ts', 'async find('],
  progress: ['apps/api/src/learning-notes/study.service.ts', 'progress(userId:'],
  lookup: ['packages/workflow-engine/src/tool.ts', "if ('lookup' in call)"],
  home: ['apps/web/src/app/page.tsx', 'export default function Page'],
  layout: ['apps/web/src/app/layout.tsx', 'export default function Layout'],
  form: ['apps/web/src/components/auth/use-sign-in.ts', 'async function login'],
  card: ['apps/web/src/components/workbench/list/app-card.tsx', '<h2>'],
  poll: ['apps/web/src/components/published-app/use-published-app.ts', 'const poll ='],
  request: ['apps/web/src/lib/api.ts', 'const token ='],
  stream: ['apps/web/src/lib/api.ts', 'const { done, value }'],
  controller: ['apps/api/src/auth/auth.controller.ts', "@Post('auth/login')"],
  login: ['apps/api/src/auth/auth.service.ts', 'async login('],
  mark: ['apps/api/src/learning-notes/learning-notes.controller.ts', "@Put('learning/progress"],
  study: ['apps/api/src/learning-notes/study.service.ts', 'class StudyService'],
  upsert: ['apps/api/src/learning-notes/study.service.ts', 'INSERT INTO'],
  entity: ['packages/database/src/run-entities.ts', 'class WorkflowRun'],
  migration: ['packages/database/src/migrations/Study1797300000000.ts', 'async up('],
  history: ['apps/worker/src/workflow-runner.ts', 'const history ='],
  model: ['packages/workflow-schema/src/index.ts', 'function initialDefinition'],
  knowledge: ['packages/knowledge/src/index.ts', 'async context('],
  engine: ['packages/workflow-engine/src/index.ts', 'function executeWorkflow'],
  tool: ['packages/workflow-engine/src/tool.ts', 'function withCatalog'],
  publish: ['apps/api/src/publications/publications.service.ts', 'async createPublishedRun'],
}
const snippets = {}
for (const [id, [file, anchor]] of Object.entries(excerpts)) {
  const lines = readFileSync(file, 'utf8').split('\n')
  const index = lines.findIndex((line) => line.includes(anchor))
  if (index < 0) throw Error(file + ' 缺少 ' + anchor)
  snippets[id] = { file, line: index + 1, code: lines.slice(index, index + 12).join('\n') }
}
writeFileSync('apps/web/src/generated/snippets.json', JSON.stringify(snippets, null, 2) + '\n')
