import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { NativeSelect } from '../../ui/native-select'
import { Play } from 'lucide-react'
import type { useWorkflowRuns } from './use-workflow-runs'

export function WorkflowRunForm({
  execution,
  write,
  saved,
}: {
  execution: ReturnType<typeof useWorkflowRuns>
  write: boolean
  saved: boolean
}) {
  const { models, fields, inputs, setInputs, busy, start } = execution
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void start()
      }}
    >
      {fields.map((field) => (
        <label key={field.name}>
          {field.name}
          {field.required ? ' *' : ''}
          {field.type === 'boolean' ? (
            <NativeSelect
              value={String(inputs[field.name] ?? '')}
              required={field.required}
              onChange={(e) => setInputs({ ...inputs, [field.name]: e.target.value === 'true' })}
            >
              <option value="">请选择</option>
              <option value="true">true</option>
              <option value="false">false</option>
            </NativeSelect>
          ) : (
            <Input
              required={field.required}
              type={field.type === 'number' ? 'number' : 'text'}
              step={field.type === 'number' ? 'any' : undefined}
              maxLength={20000}
              value={String(inputs[field.name] ?? '')}
              onChange={(e) => {
                const next = { ...inputs }
                if (e.target.value === '') delete next[field.name]
                else
                  next[field.name] =
                    field.type === 'number' ? Number(e.target.value) : e.target.value
                setInputs(next)
              }}
            />
          )}
        </label>
      ))}
      <Button disabled={!write || !saved || busy || models?.configured !== true}>
        <Play size={14} />
        {busy ? '创建任务…' : '运行已保存流程'}
      </Button>
      {!saved && <small>请先完成保存，再创建运行快照。</small>}
    </form>
  )
}
