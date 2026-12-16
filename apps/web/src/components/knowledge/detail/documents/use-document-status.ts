import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queries, isIndexing, documentPollingInterval } from '../../../../lib/queries'

export function useDocumentStatus(documentPath: string) {
  const previousStatusesRef = useRef(new Map<string, string>())
  const documents = useQuery({
    ...queries.documents(documentPath),
    staleTime: 0,
    refetchInterval: (query) => documentPollingInterval(query.state.data, !!query.state.error),
  })
  useEffect(() => {
    const previous = previousStatusesRef.current
    const next = new Map<string, string>()
    for (const document of documents.data ?? []) {
      if (isIndexing(previous.get(document.id) ?? '')) {
        if (document.status === 'ready') toast.success(document.name + ' 入库完成')
        if (document.status === 'failed')
          toast.error(document.name + ' 入库失败，请查看文档错误代码')
      }
      next.set(document.id, document.status)
    }
    previousStatusesRef.current = next
  }, [documents.data, documentPath])
  return documents
}
