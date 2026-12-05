import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
const schema = readFileSync('packages/database/prisma/schema.prisma', 'utf8')
const controllerFiles = readdirSync('apps/api/src', { recursive: true })
  .filter((path) => path.endsWith('.controller.ts'))
  .sort()
const controller = controllerFiles
  .map((path) => readFileSync('apps/api/src/' + path, 'utf8'))
  .join('\n')
const descriptions = {
  User: ['用户账号', '保存邮箱、昵称和密码摘要；不保存明文密码。'],
  Session: ['登录会话', '保存 JWT 摘要和过期时间，注销时删除记录以撤销令牌。'],
  Workspace: ['工作空间', '隔离不同用户与团队的资源。注册时创建个人空间。'],
  WorkspaceMember: ['空间成员', '连接用户与工作空间，记录 owner 等角色。'],
  WorkerHeartbeat: ['后台进程心跳', '用于判断 Worker 是否存活；本期不包含工作流任务。'],
}
const tables = [...schema.matchAll(/model\s+(\w+)\s*\{([^}]+)\}/g)].map(([, name, body]) => ({
  name,
  title: descriptions[name]?.[0] ?? name,
  description: descriptions[name]?.[1] ?? '',
  constraints: body
    .split('\n')
    .map((x) => x.trim())
    .filter((x) => x.startsWith('@@')),
  fields: body
    .split('\n')
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('@@'))
    .map((line) => {
      const [, name, type, attributes = ''] = line.match(/^(\w+)\s+(\S+)\s*(.*)$/) ?? []
      return {
        name,
        type,
        attributes,
        relation: ![
          'String',
          'DateTime',
          'Int',
          'Boolean',
          'Json',
          'Float',
          'BigInt',
          'Decimal',
          'Bytes',
        ].includes(type?.replace(/[?\[\]]/g, '')),
      }
    }),
}))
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
    '200：用户、accessToken、tokenType 和 expiresIn；401：账号或密码错误；429：限速',
  ],
  'auth/register': [
    '注册并自动登录',
    '无需登录；IP 限速',
    '{ name, email, password }',
    '201：用户、accessToken、tokenType 和 expiresIn；400：参数错误；409：邮箱重复；429：限速',
  ],
  'auth/me': [
    '当前身份',
    'Bearer JWT',
    '无',
    '200：用户、accessToken、tokenType 和 expiresIn；401：未登录',
  ],
  'auth/logout': ['退出登录', 'Bearer JWT', '无', '204：注销成功，令牌立即失效；401：未登录'],
  workspaces: ['当前用户的空间列表', 'Bearer JWT', '无', '200：[{ id, name, role }]'],
  'workspaces/:id': [
    '工作空间详情',
    'Bearer JWT + 成员权限',
    '路径参数 id',
    '200：空间详情；404：资源不存在或无权访问',
  ],
}
const apis = [...controller.matchAll(/@(Get|Post|Put|Patch|Delete)\('([^']+)'\)/g)].map(
  ([, method, path]) => ({
    method: method.toUpperCase(),
    path: '/api/v1/' + path,
    title: endpoints[path]?.[0] ?? path,
    auth: endpoints[path]?.[1] ?? '待补充',
    request: endpoints[path]?.[2] ?? '',
    response: endpoints[path]?.[3] ?? '',
  }),
)
const data = {
  schemaSource: 'packages/database/prisma/schema.prisma',
  apiSource: 'apps/api/src/**/*.controller.ts',
  tables,
  apis,
}
mkdirSync('apps/web/src/generated', { recursive: true })
writeFileSync('apps/web/src/generated/development.json', JSON.stringify(data, null, 2) + '\n')
console.log(`Development records generated: ${tables.length} tables, ${apis.length} API endpoints.`)
