import PublicationManager from '../../../../../../components/publication-manager'
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string; appId: string }>
}) {
  const { workspaceId, appId } = await params
  return <PublicationManager workspaceId={workspaceId} appId={appId} />
}
