import { useEffect, useState } from 'react'
import { request } from '../../../../lib/api'

export function useKnowledgeCatalog(workspaceId: string) {
  const [bases, setBases] = useState<{ id: string; name: string; model: string }[]>([])
  const [basesError, setBasesError] = useState('')
  const [basesReload, setBasesReload] = useState(0)
  useEffect(() => {
    let active = true
    request<{ id: string; name: string; model: string }[]>(
      `/workspaces/${workspaceId}/knowledge-bases`,
    )
      .then((r) => {
        if (active) {
          setBases(r)
          setBasesError('')
        }
      })
      .catch(() => {
        if (active) setBasesError('知识库列表加载失败，请点击刷新知识库列表重试')
      })
    return () => {
      active = false
    }
  }, [workspaceId, basesReload])

  return { bases, basesError, setBasesReload }
}
