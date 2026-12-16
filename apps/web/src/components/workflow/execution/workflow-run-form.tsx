import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { NativeSelect } from '../../ui/native-select'
import { Play } from 'lucide-react'
import type { useWorkflowRuns } from './use-workflow-runs'

export function WorkflowRunForm({
  workflowRuns,
  canEdit,
  isDraftSaved,
}: {
  workflowRuns: ReturnType<typeof useWorkflowRuns>
  canEdit: boolean
  isDraftSaved: boolean
}) {
  const { models, fields, inputs, setInputs, isStartingRun, startRun } = workflowRuns
  return (
    <form
      onSubmit={(submitEvent) => {
        submitEvent.preventDefault()
        void startRun()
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
              onChange={(inputEvent) =>
                setInputs({ ...inputs, [field.name]: inputEvent.target.value === 'true' })
              }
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
              onChange={(inputEvent) => {
                const updatedInputs = { ...inputs }
                if (inputEvent.target.value === '') delete updatedInputs[field.name]
                else
                  updatedInputs[field.name] =
                    field.type === 'number'
                      ? Number(inputEvent.target.value)
                      : inputEvent.target.value
                setInputs(updatedInputs)
              }}
            />
          )}
        </label>
      ))}
      <Button disabled={!canEdit || !isDraftSaved || isStartingRun || models?.configured !== true}>
        <Play size={14} />
        {isStartingRun ? '创建任务…' : '运行已保存流程'}
      </Button>
      {!isDraftSaved && <small>请先完成保存，再创建运行快照。</small>}
    </form>
  )
}
