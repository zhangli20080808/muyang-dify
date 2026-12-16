import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { FormSelect, SelectItem } from '../../ui/form-select'
import { Card, CardContent } from '../../ui/card'
import type { usePublication } from '../use-publication-manager'

export function IssueKeyForm({ publication }: { publication: ReturnType<typeof usePublication> }) {
  const {
    busy,
    current,
    releaseId,
    setReleaseId,
    keyName,
    setKeyName,
    releases,
    days,
    setDays,
    rate,
    setRate,
    issueKey,
  } = publication
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <h2>签发应用密钥</h2>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            void issueKey()
          }}
        >
          <label>
            名称
            <Input
              required
              maxLength={60}
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
            />
          </label>
          <label>
            固定发布版本
            <FormSelect
              placeholder="选择版本"
              required
              value={releaseId}
              onValueChange={(nextValue) => setReleaseId(nextValue)}
            >
              {releases.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  v{r.version} · r{r.sourceRevision}
                </SelectItem>
              ))}
            </FormSelect>
          </label>
          <label>
            有效天数
            <Input
              type="number"
              min={1}
              max={365}
              required
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            />
          </label>
          <label>
            每分钟创建运行上限
            <Input
              type="number"
              min={1}
              max={60}
              required
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
          </label>
          <Button disabled={busy || !current || !releaseId}>签发 API Key</Button>
        </form>
      </CardContent>
    </Card>
  )
}
