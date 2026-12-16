import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { FormSelect, SelectItem } from '../ui/form-select'
import { Card, CardContent } from '../ui/card'
import { type usePublishedApp } from './use-published-app'

export function RunForm({ execution }: { execution: ReturnType<typeof usePublishedApp> }) {
  const { app, values, setValues, submit, busy } = execution
  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        <h2>填写输入</h2>
        {app && (
          <form onSubmit={submit} className="grid gap-5">
            {app.inputs.map((f) => (
              <label key={f.name}>
                {f.name}
                {f.required ? ' *' : '（选填）'}
                {f.type === 'boolean' ? (
                  <FormSelect
                    placeholder="请选择"
                    clearable
                    aria-label={f.name}
                    required={f.required}
                    value={values[f.name] ?? ''}
                    onValueChange={(nextValue) => setValues({ ...values, [f.name]: nextValue })}
                  >
                    <SelectItem value="true">是 / true</SelectItem>
                    <SelectItem value="false">否 / false</SelectItem>
                  </FormSelect>
                ) : f.type === 'number' ? (
                  <Input
                    aria-label={f.name}
                    type="number"
                    step="any"
                    required={f.required}
                    value={values[f.name] ?? ''}
                    onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                  />
                ) : (
                  <Textarea
                    aria-label={f.name}
                    required={f.required}
                    maxLength={20000}
                    value={values[f.name] ?? ''}
                    onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                  />
                )}
              </label>
            ))}
            <Button disabled={busy}>{busy ? '正在提交…' : '提交运行'}</Button>
            <small>会调用服务端配置的真实模型。页面不会自动重复提交请求。</small>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
