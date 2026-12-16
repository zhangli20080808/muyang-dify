'use client'
import { Brand } from '../brand'
import { useModelSettings } from './use-model-settings'
import { LocalModels } from './local-models'
import { ConnectionCard } from './connection-card'
import { ConnectionForm } from './connection-form'
export default function ModelSettings({ workspaceId }: { workspaceId: string }) {
  const settings = useModelSettings(workspaceId)
  const { error, notice, loading, canEdit, rows } = settings
  return (
    <main className="doc-page">
      <Brand />
      <a className="mt-5 inline-block text-sm" href="/">
        ← 返回工作台
      </a>
      <h1>模型服务</h1>
      <p>连接 OpenAI 兼容模型服务。密钥仅加密保存在服务端，不会写入工作流或返回页面。</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {loading && <p role="status">正在加载连接…</p>}
      <LocalModels settings={settings} />
      <div className="my-6 grid gap-4 md:grid-cols-2">
        {rows.map((row) => (
          <ConnectionCard key={row.id} row={row} settings={settings} />
        ))}
      </div>
      {!loading && !rows.length && <p>尚无网页管理的连接，已有服务端模型配置仍可使用。</p>}
      {canEdit ? (
        <ConnectionForm settings={settings} />
      ) : (
        <p>当前角色只可查看连接，管理需要 owner/admin 权限。</p>
      )}
    </main>
  )
}
