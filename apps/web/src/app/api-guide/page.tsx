import { Brand } from '../../components/brand'
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '../../components/ui/table'
import records from '../../generated/development.json'
export default function ApiGuide() {
  return (
    <main className="doc-page">
      <div className="mb-6">
        <Brand />
      </div>
      <a href="/development#api">← 分期接口目录</a>
      <h1>Apifox 分期导入</h1>
      <p>
        请求模型的中文说明直接写在 Zod 源字段的 describe
        中；查询参数和路径参数也包含参数级说明，路径标识的获取方法可直接在 Apifox 查看。所有导出由
        pnpm docs:generate 生成，不能手改 JSON 文件。
      </p>
      <p>
        模型“中文名”对应 title，“说明”对应
        description。导出同时提供两者，覆盖顶层模型及嵌套字段；pnpm test:openapi 要求两项缺失数均为
        0，并打印 Login、App 完整模型。
      </p>
      <p>每期只包含该期新增端点。首次导入推荐用全量文件，后续开发按阶段增量导入即可。</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>阶段</TableHead>
            <TableHead>新增接口</TableHead>
            <TableHead>OpenAPI 文件 / 导入 URL</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.apiPhases.map((p) => (
            <TableRow key={p.id}>
              <TableCell>{p.label}</TableCell>
              <TableCell>{p.count}</TableCell>
              <TableCell>
                <a href={p.openapiUrl}>{p.openapiUrl}</a>
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell>全量，按阶段分组</TableCell>
            <TableCell>{records.apis.length}</TableCell>
            <TableCell>
              <a href="/openapi/all.json">/openapi/all.json</a>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <h2>导入与配置</h2>
      <ol>
        <li>
          在 Apifox 中使用 OpenAPI/Swagger 文件或 URL 导入；可下载上述 JSON，也可填完整 URL，例如
          http://localhost:4300/openapi/phase-03.json。
        </li>
        <li>
          服务地址使用 http://localhost:4300（经前端代理），或 http://127.0.0.1:4301（直连
          API）。接口路径已含 /api/v1，不要重复添加。
        </li>
        <li>
          通过一期登录或注册获取 data.accessToken。在项目或目录的 Bearer Token 认证处填入该
          JWT，亦可保存为环境变量 accessToken 后使用 {'{{accessToken}}'}。不需要输入 DeepSeek 密钥。
        </li>
        <li>
          先 GET /workspaces，取得实际 workspaceId；创建应用取得 appId，创建运行取得
          runId，替换接口中的路径参数。
        </li>
        <li>
          更新导入时按“HTTP
          方法＋路径”识别同一端点，检查变更预览后更新原接口，不按接口名称重复新建。各期 tags
          对应阶段目录。
        </li>
      </ol>
      <h2>建议调用顺序</h2>
      <p>
        一期：登录/注册 → 当前身份 → 空间列表。二期：创建应用 → 读取草稿 → 修改定义 → 保存 →
        校验。三期：查看模型目录 → 创建运行 → SSE/详情 → 查看结果或取消。
      </p>
      <h2>几个容易出错的地方</h2>
      <ul>
        <li>
          第五期新增 12 个接口：发布管理使用 JWT，invoke 路径使用应用 API Key；独立增量文件
          /openapi/phase-05.json。不可混用两种令牌。
        </li>
        <li>创建应用必须传 type: workflow；名称和描述限制已写入请求 Schema。</li>
        <li>
          保存草稿需要完整 definition、schemaVersion: 1，以及读取草稿响应的 ETag。将 ETag 原样放进
          If-Match（包含双引号），缺少返回 428，过期返回 412。
        </li>
        <li>
          创建运行的 revision 使用最近一次成功保存返回的 revision；示例值 1 不是固定版本。inputs
          必须符合 Start 节点字段类型。
        </li>
        <li>
          运行事件返回 text/event-stream，用 Bearer JWT 请求。after
          是已接收的最后序号；node、complete、auth_error、error 是事件名。模型密钥只留服务端。
        </li>
        <li>
          服务端图校验、变量依赖、权限、并发和事务规则无法完全表达为 OpenAPI，最终以实际 API
          校验为准。
        </li>
      </ul>
      <p>
        文件由 pnpm docs:generate 从控制器与校验定义生成。不包含真实账号密码、JWT
        或模型密钥。当前尚未在 Apifox 客户端实际执行导入验收。
      </p>
    </main>
  )
}
