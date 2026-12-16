import { toast } from 'sonner'
import { LoaderCircle } from 'lucide-react'
import { Button } from '../ui/button'
import { Card, CardContent } from '../ui/card'
import { FormSelect, SelectItem } from '../ui/form-select'
import { Badge } from '../ui/badge'
import type { Connection, useModelSettings } from './use-model-settings'

export function ConnectionCard({
  row,
  settings,
}: {
  row: Connection
  settings: ReturnType<typeof useModelSettings>
}) {
  const { canEdit, busy, pending, results, testModels, setTestModels, edit, test, toggle } =
    settings
  return (
    <Card key={row.id}>
      <CardContent className="space-y-3 p-5">
        <div className="flex justify-between">
          <strong>{row.name}</strong>
          <Badge variant="secondary">{row.enabled ? '已启用' : '已停用'}</Badge>
        </div>
        <p className="break-all text-xs">
          {row.baseUrl} · {row.apiProtocol === 'responses' ? 'Responses' : 'Chat Completions'}
        </p>
        <p className="text-xs">
          密钥：{row.keyMask} · 模型：{row.models.join('、')}
        </p>
        {canEdit && (
          <>
            <FormSelect
              aria-label={`${row.name} 测试模型`}
              disabled={busy}
              value={testModels[row.id] ?? row.models[0]}
              onValueChange={(nextValue) => setTestModels({ ...testModels, [row.id]: nextValue })}
            >
              {row.models.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </FormSelect>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  edit(row)
                  toast.info(`正在编辑「${row.name}」，请在下方表单修改`)
                  document
                    .getElementById('model-connection-form')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
              >
                编辑
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !row.enabled}
                aria-busy={pending === 'test:' + row.id}
                onClick={() => test(row)}
              >
                {pending === 'test:' + row.id ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    测试中…
                  </>
                ) : (
                  '测试连接'
                )}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => toggle(row)}>
                {pending === 'toggle:' + row.id ? '处理中…' : row.enabled ? '停用' : '启用'}
              </Button>
            </div>
            {pending === 'test:' + row.id && (
              <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                正在调取模型接口，请稍候…
              </p>
            )}
            {results[row.id] && (
              <p
                role={results[row.id].ok ? 'status' : 'alert'}
                className={
                  results[row.id].ok
                    ? 'text-sm text-emerald-600 dark:text-emerald-400'
                    : 'error text-sm'
                }
              >
                {results[row.id].text}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
