'use client'
import { Library } from 'lucide-react'
import { WorkspaceShell } from '../../workspace/workspace-shell'
import { signOut } from '../../workspace/use-shell-data'
import { KnowledgeLoading } from '../knowledge-loading'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Card, CardContent } from '../../ui/card'
import { Skeleton } from '../../ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '../../ui/tabs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../ui/alert-dialog'
import { providerNames } from '../shared'

import { useKnowledgeDetail } from './use-knowledge-detail'
import { DocumentsTab } from './documents/documents-tab'
import { RetrievalTab } from './search-tab'
import { KnowledgeSettingsTab } from './settings-tab'

export default function KnowledgeDetail({
  workspaceId,
  knowledgeBaseId,
}: {
  workspaceId: string
  knowledgeBaseId: string
}) {
  const knowledgeDetail = useKnowledgeDetail(workspaceId, knowledgeBaseId)
  const {
    data,
    shellError,
    base,
    missing,
    error,
    busy,
    pending,
    toDelete,
    setToDelete,
    tab,
    setTab,
    canEdit,
    retryLoading,
    removeDocument,
  } = knowledgeDetail

  if (!data) return <KnowledgeLoading error={shellError} />
  return (
    <WorkspaceShell
      spaces={data.spaces}
      workspaceId={workspaceId}
      user={data.user}
      active="knowledge"
      title={base?.name ?? '知识库'}
      onWorkspaceChange={(target) => window.location.assign(`/w/${target}/knowledge`)}
      logout={() => void signOut()}
    >
      <a href={`/w/${workspaceId}/knowledge`} className="text-sm text-primary">
        ← 知识库
      </a>
      <header className="workbench-heading">
        <div>
          <span className="eyebrow">KNOWLEDGE BASE</span>
          <h1>{base?.name ?? '知识库'}</h1>
          {base && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-normal">
                {providerNames[base.provider]}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {base.model} · {base.dimensions} 维
              </span>
            </div>
          )}
        </div>
        {!canEdit && (
          <Badge variant="outline" className="font-normal">
            只读
          </Badge>
        )}
      </header>
      {error && (
        <div role="alert" className="error mb-5 flex items-center justify-between gap-3">
          {error}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void retryLoading()}>
            重试
          </Button>
        </div>
      )}
      {missing ? (
        <section className="app-empty">
          <span className="empty-icon">
            <Library size={30} />
          </span>
          <h2>知识库不存在</h2>
          <p>它可能不属于当前工作空间，或已被移除。</p>
          <Button variant="outline" asChild>
            <a href={`/w/${workspaceId}/knowledge`}>返回知识库列表</a>
          </Button>
        </section>
      ) : !base ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-6">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="documents">文档</TabsTrigger>
                <TabsTrigger value="search">召回测试</TabsTrigger>
                <TabsTrigger value="settings">设置</TabsTrigger>
              </TabsList>

              <DocumentsTab knowledgeDetail={knowledgeDetail} />

              <RetrievalTab knowledgeDetail={knowledgeDetail} />

              <KnowledgeSettingsTab knowledgeDetail={knowledgeDetail} workspaceId={workspaceId} />
            </Tabs>
          </CardContent>
        </Card>
      )}

      <AlertDialog
        open={!!toDelete}
        onOpenChange={(v) => {
          if (!busy) setToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除“{toDelete?.name}”？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后立即停止召回这份文档，向量会在后台清理，此操作不能恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault()
                const target = toDelete
                if (!target) return
                void removeDocument(target.id)
              }}
            >
              {pending === 'delete' ? '删除中…' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkspaceShell>
  )
}
