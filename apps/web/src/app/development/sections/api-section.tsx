import records from '../../../generated/development.json'
import styles from '../records.module.css'
import { Input } from '../../../components/ui/input'
import { FormSelect, SelectItem } from '../../../components/ui/form-select'

import { Code } from '../reader/code-block'

export function ApiSection({
  search,
  setSearch,
  apiPhase,
  setApiPhase,
  errorCode,
}: {
  errorCode?: string
  search: string
  setSearch: (value: string) => void
  apiPhase: string
  setApiPhase: (value: string) => void
}) {
  const apis = records.apis.filter(
    (a) =>
      (apiPhase === 'all' || String(a.phase) === apiPhase) &&
      (a.method + a.path + a.title).toLowerCase().includes(search.toLowerCase()),
  )

  const errorDetails = records.apiErrors.filter((item) => item.code === errorCode)
  return (
    <>
      <div className={styles.notice}>
        只列当前控制器中已经实现的端点。控制台使用 Bearer JWT 认证；业务 invoke
        接口使用绑定发布版本的应用 API Key。
      </div>
      {errorCode && errorDetails.length > 0 && (
        <section className={styles.entity} id={'api/error-' + errorCode} aria-label="错误码详情">
          <h3>{errorCode}</h3>
          <ul className="grid gap-2 text-sm">
            {errorDetails.map((item, index) => (
              <li key={`${item.path}-${index}`}>
                <code>{item.status}</code> {item.message} <code>{item.path}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Input
        className={styles.search}
        aria-label="搜索 API"
        placeholder="搜索路径、方法或用途"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <label>
        按新增阶段查看{' '}
        <FormSelect value={apiPhase} onValueChange={(nextValue) => setApiPhase(nextValue)}>
          <SelectItem value="all">全部阶段</SelectItem>
          {records.apiPhases.map((phase) => (
            <SelectItem key={phase.id} value={String(phase.number)}>
              {phase.label}（新增 {phase.count} 个）
            </SelectItem>
          ))}
        </FormSelect>
      </label>
      <p>
        各期文件只含本期新增接口，不重复以前的接口；请求 Body、路径/查询参数、Bearer
        JWT、ETag/If-Match 和 SSE 已包含在导入文件中。
      </p>
      <p>
        <a href="/openapi/all.json" download>
          下载全量 OpenAPI（按阶段分组）
        </a>{' '}
        ·{' '}
        <a href="/api-guide" target="_blank" rel="noreferrer">
          Apifox 导入指引与调用顺序
        </a>
      </p>
      {records.apiPhases
        .filter(
          (phase) =>
            (apiPhase === 'all' || String(phase.number) === apiPhase) &&
            apis.some((a) => a.phase === phase.number),
        )
        .map((phase) => (
          <section key={phase.id}>
            <h2>
              {phase.label} · 新增 {phase.count} 个接口
            </h2>
            <p>{phase.description}</p>
            <p>
              <a href={phase.openapiUrl} download>
                下载本期 OpenAPI
              </a>{' '}
              ·{' '}
              <a href={phase.openapiUrl} target="_blank" rel="noreferrer">
                打开导入 URL
              </a>
            </p>
            {apis
              .filter((a) => a.phase === phase.number)
              .map((a) => (
                <section
                  className={styles.entity}
                  key={a.method + a.path}
                  id={'api/' + encodeURIComponent(a.method + ' ' + a.path)}
                >
                  <div className={styles.apiTitle}>
                    <span className={a.method === 'GET' ? styles.get : styles.post}>
                      {a.method}
                    </span>
                    <code>{a.path}</code>
                  </div>
                  <h3>{a.title}</h3>
                  <dl>
                    <dt>认证与校验</dt>
                    <dd>{a.auth}</dd>
                    <dt>请求内容</dt>
                    <dd>
                      <code>{a.request}</code>
                    </dd>
                    <dt>返回值</dt>
                    <dd>{a.response}</dd>
                  </dl>
                </section>
              ))}
          </section>
        ))}
      {!apis.length && <p role="status">没有匹配的接口。</p>}
      <h2>创建应用示例</h2>
      <p>
        创建应用 Body 的 type 必填，目前仅接受 workflow；缺少该字段也会返回
        INVALID_INPUT。description 可省略，name 必填。
      </p>
      <Code text={'{ "name": "测试", "description": "xxxx", "type": "workflow" }'} />
      <h2>统一响应</h2>
      <Code
        text={
          '// 成功\n{ "data": { "...": "业务内容" }, "requestId": "请求标识" }\n\n// 失败\n{ "error": { "code": "错误码", "message": "错误说明" }, "requestId": "请求标识" }'
        }
      />
      <p>
        注册昵称为 2–40 字，密码为 12–128
        个字符；邮箱统一去空白、转小写。注册会同时创建账号、个人空间与会话，失败时整体回滚。退出登录成功为
        204，无响应体。登录成功返回 accessToken、tokenType、expiresIn（31536000 秒，即 365 天）和
        user；auth/me 只返回 user，不续期。旧令牌保持原有效期，需要重新登录获取一年期令牌。前端
        token 保存在当前标签页
        sessionStorage，关闭标签页后需重新登录；未登录或登录失效时访问空间页面会跳到登录页，登录后返回原页面，站内入口一律同标签页跳转。
      </p>
      <p>
        源码：<code>{records.apiSource}</code>。该目录用于阅读，不提供带真实凭证的在线试调用。
      </p>
    </>
  )
}
