import { LoaderCircle, RefreshCw } from 'lucide-react'
import { DocumentReader } from './document-reader'
import { Badge } from '../../../ui/badge'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { TabsContent } from '../../../ui/tabs'
import { documentStatusNames, errorHint } from '../../shared'

import type { useKnowledgeDetail } from '../use-knowledge-detail'

export function DocumentsTab({
  knowledgeDetail,
}: {
  knowledgeDetail: ReturnType<typeof useKnowledgeDetail>
}) {
  const {
    documentPath,
    docs,
    busy,
    pending,
    setToDelete,
    reader,
    setReader,
    fileInputRef,
    canEdit,
    uploadDocument,
    retryDocument,
    refresh,
  } = knowledgeDetail
  return (
    <TabsContent value="documents" className="space-y-5 pt-4">
      {canEdit && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (formEvent) => {
            formEvent.preventDefault()
            const upload = fileInputRef.current?.files?.[0]
            if (!upload) return
            if (await uploadDocument(upload)) {
              if (fileInputRef.current) fileInputRef.current.value = ''
            }
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="mb-2 block text-sm">文档文件</span>
            <Input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.markdown"
              required
              disabled={busy}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {pending === 'upload' && <LoaderCircle className="animate-spin" />}
            {pending === 'upload' ? '上传中…' : '上传文档'}
          </Button>
        </form>
      )}
      <p className="text-xs text-muted-foreground">
        支持 UTF-8 TXT、Markdown，单文件不超过 256 KiB。入库在后台进行，排队和处理中会自动刷新状态。
      </p>
      {!docs.length ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          还没有文档。上传后会自动分段并向量化。
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {docs.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{document.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge
                    variant={
                      document.status === 'failed'
                        ? 'destructive'
                        : document.status === 'ready'
                          ? 'secondary'
                          : 'outline'
                    }
                    className="font-normal"
                  >
                    {documentStatusNames[document.status] ?? document.status}
                  </Badge>
                  <span>{document.chunkCount} 个有效切片</span>
                  <span>上传于 {new Date(document.createdAt).toLocaleString()}</span>
                  {document.activeGeneration && document.status !== 'ready' && (
                    <span>（保留旧索引）</span>
                  )}
                  {document.errorCode && (
                    <span role="alert" className="text-destructive">
                      {document.errorCode}
                      {errorHint(document.errorCode) && `：${errorHint(document.errorCode)}`}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReader({ id: document.id, mode: 'source' })}
                >
                  查看原文
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReader({ id: document.id, mode: 'chunks' })}
                >
                  查看切片
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canEdit || busy || ['queued', 'processing'].includes(document.status)}
                  onClick={() => void retryDocument(document.id)}
                >
                  {pending === 'retry' && <LoaderCircle className="animate-spin" />}
                  重建 / 重试
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={!canEdit || busy}
                  onClick={() => setToDelete(document)}
                >
                  删除
                </Button>
              </div>
              {reader?.id === document.id && (
                <div className="w-full">
                  <DocumentReader
                    key={
                      document.id +
                      ':' +
                      reader.mode +
                      ':' +
                      (reader.mode === 'chunks' ? document.activeGeneration : '')
                    }
                    path={documentPath + '/' + document.id}
                    doc={document}
                    mode={reader.mode}
                    close={() => setReader(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void refresh()}>
        <RefreshCw size={13} />
        {pending === 'refresh' ? '刷新中…' : '刷新状态'}
      </Button>
    </TabsContent>
  )
}
