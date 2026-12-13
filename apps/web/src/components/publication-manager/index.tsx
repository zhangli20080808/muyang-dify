'use client'
import { Brand } from '../brand'
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs'
import { usePublication } from './use-publication-manager'
import { ReleaseStatus } from './releases/release-status'
import { ReleaseVersions } from './releases/release-versions'
import { ApiKeyTab } from './api-keys/api-key-tab'
export default function PublicationManager({
  workspaceId,
  appId,
}: {
  workspaceId: string
  appId: string
}) {
  const publication = usePublication(workspaceId, appId)
  const { name, base, error, notice, busy, loading } = publication
  return (
    <main className="doc-page max-w-5xl">
      <Brand />
      <nav className="my-5 flex flex-wrap gap-5 text-sm">
        <a href="/">← 工作台</a>
        <a href={base + '/workflow'}>工作流编辑器</a>
        <a href={base + '/use'}>使用应用 ↗</a>
        <a href="/development/phase-5">第五期开发记录</a>
      </nav>
      <h1>{name || '应用'} · 发布与 API</h1>
      <p>
        发布已保存的流程供空间成员使用。草稿修改不会改变已发布版本；模型连接凭据仍由服务端管理。
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {busy && (
        <p role="status" aria-live="polite">
          正在处理，请勿重复提交…
        </p>
      )}
      {loading ? (
        <p role="status">正在加载…</p>
      ) : (
        <>
          <ReleaseStatus publication={publication} />
          <Tabs defaultValue="versions">
            <TabsList>
              <TabsTrigger value="versions">发布版本</TabsTrigger>
              <TabsTrigger value="keys">API Key 与调用</TabsTrigger>
            </TabsList>
            <ReleaseVersions publication={publication} />
            <ApiKeyTab publication={publication} appId={appId} />
          </Tabs>
        </>
      )}
    </main>
  )
}
