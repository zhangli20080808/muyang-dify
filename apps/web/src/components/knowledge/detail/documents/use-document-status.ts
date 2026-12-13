import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { request } from '../../../../lib/api'
import type { KnowledgeDocumentInfo as Doc } from '../../shared'

export function useDocumentStatus(path: string, onError: (error: unknown) => void) {
  const [docs, setDocs] = useState<Doc[]>([])
  const documentStatuses = useRef<Record<string, string>>({})
  const documentRequest = useRef(0)
  async function documents() {
    const sequence = ++documentRequest.current
    const next = await request<Doc[]>(path)
    if (sequence !== documentRequest.current) return
    for (const doc of next) {
      const previous = documentStatuses.current[doc.id]
      if (previous && ['queued', 'processing'].includes(previous)) {
        if (doc.status === 'ready') toast.success(doc.name + ' 入库完成')
        else if (doc.status === 'failed') toast.error(doc.name + ' 入库失败，请查看文档错误代码')
      }
      documentStatuses.current[doc.id] = doc.status
    }
    setDocs(next)
  }
  useEffect(() => {
    void documents().catch(onError)
    return () => {
      documentRequest.current++
    }
  }, [path])
  useEffect(() => {
    if (!docs.some((d) => ['queued', 'processing'].includes(d.status))) return
    const timer = setTimeout(() => void documents().catch(onError), 3000)
    return () => clearTimeout(timer)
  }, [docs, path])

  return { docs, documents }
}
