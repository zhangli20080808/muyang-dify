import Editor from '../../../../../../components/workflow/editor'
export default async function Page({
  params,
}: {
  params: Promise<{ workspaceId: string; appId: string }>
}) {
  const { workspaceId, appId } = await params
  return <Editor workspaceId={workspaceId} appId={appId} />
}
