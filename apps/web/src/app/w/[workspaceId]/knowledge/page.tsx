import KnowledgeList from '../../../../components/knowledge/list/knowledge-list'
export default async function Page({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params
  return <KnowledgeList workspaceId={workspaceId} />
}
