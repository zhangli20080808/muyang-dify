import ApiCommandGuide from './api-command-guide'
import { Button } from '../../ui/button'
import { Card, CardContent } from '../../ui/card'
import { TabsContent } from '../../ui/tabs'
import type { usePublication } from '../use-publication-manager'
import { KeyCard } from './key-card'
import { IssueKeyForm } from './issue-key-form'

export function ApiKeyTab({
  publication,
  appId,
}: {
  publication: ReturnType<typeof usePublication>
  appId: string
}) {
  const { admin, secret, setSecret, copyKey, keys } = publication
  return (
    <TabsContent value="keys" className="space-y-5">
      <p>
        API Key
        固定绑定一个发布版本。后续发布不会悄悄切换业务系统使用的流程；停止发布或归档会阻止调用。
      </p>
      {admin && <IssueKeyForm publication={publication} />}
      {secret && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <p role="status">请私下保存；新密钥可由管理员再次查看。不要将它填写到工作流节点中。</p>
            <pre
              aria-label="新签发的完整 API Key"
              className="whitespace-pre-wrap break-all rounded-lg border bg-muted p-4 font-mono text-sm select-all"
            >
              {secret}
            </pre>
            <Button variant="outline" onClick={() => void copyKey()}>
              复制密钥
            </Button>
            <Button variant="ghost" onClick={() => setSecret('')}>
              已保存，隐藏密钥
            </Button>
          </CardContent>
        </Card>
      )}
      {admin && keys.map((k) => <KeyCard key={k.id} k={k} publication={publication} />)}
      {!admin && <p>当前角色无法查看、签发或撤销应用密钥。</p>}
      <Card>
        <CardContent className="space-y-3 p-5">
          <h2>版本、密钥和运行记录是什么关系？</h2>
          <p>打开“发布与 API”只进入管理页面，不会自动发布、生成 Key 或执行流程。</p>
          <p>
            保存草稿得到 r56 这样的修订号；发布后得到 v1
            这样的固定流程快照。一份发布版本可以签发多把 Key，例如分别交给系统 A 和系统
            B，方便单独限流和撤销。
          </p>
          <p>
            只有点击“签发 API Key”才会生成一个新的随机密钥。它不是某次执行的编号；同一把有效 Key
            可以重复调用，通常给一个业务系统签发一次即可。
          </p>
          <p>
            每次调用创建接口才会生成一条新运行记录和独立
            runId。不同输入可能得到不同结果；即使输入一样，模型生成也可能不同。换 Key
            本身不会改变流程内容，真正决定流程的是 Key 绑定的发布版本。
          </p>
          <p>
            例如：草稿 r56 → 发布 v1 → 给系统 A 签发 Key A → 用 Key A 调用三次 → 得到三个
            runId。后来发布 v2，Key A 仍使用 v1；要调用 v2，需要明确签发绑定 v2 的密钥。
          </p>
        </CardContent>
      </Card>
      <h2>业务调用方式</h2>
      <p>使用应用 API Key，不使用登录 JWT。先创建异步任务，再查询结果；两步均需 Bearer 密钥。</p>
      <ApiCommandGuide appId={appId} />
      <small>
        示例 query 请按开始节点字段修改。每个应用最多 5
        个排队或执行中的任务；失败请求不自动重试，避免重复计费。密钥列表显示最近 100 条。
      </small>
      <a className="block text-sm" href="/openapi/phase-05.json">
        第五期 Apifox / OpenAPI 增量
      </a>
    </TabsContent>
  )
}
