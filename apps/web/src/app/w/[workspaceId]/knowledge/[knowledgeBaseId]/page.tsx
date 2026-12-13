import KnowledgeDetail from '../../../../../components/knowledge/detail/knowledge-detail'
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string; knowledgeBaseId: string }>
}) {
  const { workspaceId, knowledgeBaseId } = await params
  return <KnowledgeDetail workspaceId={workspaceId} knowledgeBaseId={knowledgeBaseId} />
}
