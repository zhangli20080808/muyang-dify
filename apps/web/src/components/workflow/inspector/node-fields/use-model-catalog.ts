import { useEffect, useState } from 'react'
import { request } from '../../../../lib/api'

export function useModelCatalog(workspaceId: string) {
  const [catalog, setCatalog] = useState<{
    localModels?: string[]
    models: string[]
    legacyConfigured?: boolean
    connections: {
      connectionId: string
      connectionName: string
      apiProtocol?: string
      model: string
    }[]
  } | null>(null)
  const [catalogError, setCatalogError] = useState('')
  const [catalogReload, setCatalogReload] = useState(0)
  useEffect(() => {
    let active = true
    request<typeof catalog>(`/workspaces/${workspaceId}/models`)
      .then((r) => {
        if (active) {
          setCatalog(r)
          setCatalogError('')
        }
      })
      .catch(() => {
        if (active) setCatalogError('模型目录加载失败，请点击刷新模型目录重试')
      })
    return () => {
      active = false
    }
  }, [workspaceId, catalogReload])

  return { catalog, catalogError, setCatalogReload }
}
