'use client'
import { ArrowUpRight, Library, Plus } from 'lucide-react'
import { WorkspaceShell } from '../../workspace/workspace-shell'
import { signOut } from '../../workspace/use-shell-data'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Card, CardContent } from '../../ui/card'
import { Skeleton } from '../../ui/skeleton'
import { providerNames } from '../shared'

import { KnowledgeLoading } from '../knowledge-loading'
import { CreateKnowledgeDialog } from './create-knowledge-dialog'
import { useKnowledgeList } from './use-knowledge-list'

export default function KnowledgeList({ workspaceId }: { workspaceId: string }) {
  const knowledgeList = useKnowledgeList(workspaceId)
  const {
    data,
    shellError,
    bases,
    loading,
    busy,
    error,
    canEdit,
    loadKnowledgeBases,
    openCreateDialog,
  } = knowledgeList
  if (!data) return <KnowledgeLoading error={shellError} />
  return (
    <WorkspaceShell
      spaces={data.spaces}
      workspaceId={workspaceId}
      user={data.user}
      active="knowledge"
      title="知识库"
      onWorkspaceChange={(id) => window.location.assign(`/w/${id}/knowledge`)}
      logout={() => void signOut()}
    >
      <header className="workbench-heading">
        <div>
          <span className="eyebrow">KNOWLEDGE BASES</span>
          <h1>知识库</h1>
          <p>上传资料并向量化，供工作流里的知识检索节点使用。</p>
        </div>
        <Button disabled={!canEdit || busy} onClick={openCreateDialog}>
          <Plus />
          创建知识库
        </Button>
      </header>
      {error && (
        <div role="alert" className="error mb-5 flex items-center justify-between gap-3">
          {error}
          <Button size="sm" variant="outline" onClick={() => loadKnowledgeBases(true)}>
            重试
          </Button>
        </div>
      )}
      {!canEdit && (
        <p className="mb-5 text-xs text-muted-foreground">
          当前空间为只读权限，可以查看知识库和文档。
        </p>
      )}
      <div className="app-grid">
        {loading
          ? Array.from({ length: 3 }, (_, i) => (
              <Card key={i}>
                <CardContent className="space-y-5 p-5">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            ))
          : bases.map((knowledgeBase) => (
              <Card className="app-card group" key={knowledgeBase.id}>
                <CardContent className="p-5">
                  <span className="app-icon">
                    <Library size={21} />
                  </span>
                  <h2>
                    <a href={`/w/${workspaceId}/knowledge/${knowledgeBase.id}`}>
                      {knowledgeBase.name}
                      <ArrowUpRight size={15} />
                    </a>
                  </h2>
                  <p>
                    {knowledgeBase.model} · {knowledgeBase.dimensions} 维
                  </p>
                  <div className="app-card-bottom">
                    <Badge variant="secondary" className="font-normal text-[10px]">
                      {providerNames[knowledgeBase.provider]}
                    </Badge>
                    <time dateTime={knowledgeBase.createdAt}>
                      创建于 {new Date(knowledgeBase.createdAt).toLocaleDateString()}
                    </time>
                  </div>
                </CardContent>
              </Card>
            ))}
      </div>
      {!loading && !bases.length && !error && (
        <section className="app-empty">
          <span className="empty-icon">
            <Library size={30} />
          </span>
          <h2>创建你的第一个知识库</h2>
          <p>上传一份资料，让工作流能够检索其中的内容。</p>
          {canEdit && (
            <Button onClick={openCreateDialog}>
              <Plus />
              创建知识库
            </Button>
          )}
        </section>
      )}
      <CreateKnowledgeDialog knowledgeList={knowledgeList} />
    </WorkspaceShell>
  )
}
