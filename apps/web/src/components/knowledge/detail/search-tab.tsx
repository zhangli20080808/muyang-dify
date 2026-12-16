import { LoaderCircle } from 'lucide-react'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { FormSelect, SelectItem } from '../../ui/form-select'
import { TabsContent } from '../../ui/tabs'

import type { useKnowledgeDetail } from './use-knowledge-detail'

export function RetrievalTab({
  knowledgeDetail,
}: {
  knowledgeDetail: ReturnType<typeof useKnowledgeDetail>
}) {
  const { hits, searched, busy, pending, query, setQuery, topK, setTopK, search } = knowledgeDetail
  return (
    <TabsContent value="search" className="space-y-5 pt-4">
      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault()
          void search()
        }}
      >
        <label className="text-sm">
          检索问题
          <Input
            required
            maxLength={2000}
            value={query}
            placeholder="例如：星河产品保修多久？"
            className="mt-2"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="text-sm">
          召回数量
          <FormSelect
            aria-label="召回数量"
            className="mt-2 w-full"
            value={topK}
            onValueChange={(nextValue) => setTopK(Number(nextValue))}
          >
            {[1, 3, 5, 10].map((n) => (
              <SelectItem key={n} value={String(n)}>
                Top {n}
              </SelectItem>
            ))}
          </FormSelect>
        </label>
        <Button type="submit" disabled={busy || !query.trim()} className="self-end">
          {pending === 'search' && <LoaderCircle className="animate-spin" />}
          {pending === 'search' ? '检索中…' : '测试检索'}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        检索会调用知识库配置的嵌入模型；没有命中不代表服务错误。
      </p>
      {hits.map((h, i) => (
        <article key={h.id} className="space-y-2 rounded-lg border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <strong>
              [{i + 1}] {h.documentName} · 第 {h.startLine}-{h.endLine} 行
            </strong>
            <span className="text-xs text-muted-foreground">相似度 {h.score.toFixed(3)}</span>
          </div>
          <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs leading-6">
            {h.content}
          </pre>
        </article>
      ))}
      {searched && !hits.length && (
        <p className="text-sm text-muted-foreground">没有命中任何分段。</p>
      )}
    </TabsContent>
  )
}
