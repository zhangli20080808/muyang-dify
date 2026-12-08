import PublishedApp from '../../../../../../components/published-app'
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string; appId: string }>
}) {
  const { workspaceId, appId } = await params
  return <PublishedApp workspaceId={workspaceId} appId={appId} />
}
