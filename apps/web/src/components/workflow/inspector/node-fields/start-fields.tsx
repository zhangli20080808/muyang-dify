import { Checkbox } from '@/components/ui/choice'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { type WorkflowNode } from '@zhiliu/workflow-schema'

export function StartFields({
  node,
  change,
}: {
  node: Extract<WorkflowNode, { kind: 'start' }>
  change: (node: WorkflowNode) => void
}) {
  return (
    <>
      <h3>输入字段</h3>
      {node.config.inputs.map((input, i) => (
        <div className="field-row" key={i}>
          <Input
            aria-label="输入名称"
            value={input.name}
            onChange={(e) =>
              change({
                ...node,
                config: {
                  inputs: node.config.inputs.map((v, j) =>
                    j === i ? { ...v, name: e.target.value } : v,
                  ),
                },
              })
            }
          />
          <FormSelect
            aria-label="输入类型"
            value={input.type}
            onValueChange={(nextValue) =>
              change({
                ...node,
                config: {
                  inputs: node.config.inputs.map((v, j) =>
                    j === i ? { ...v, type: nextValue as typeof v.type } : v,
                  ),
                },
              })
            }
          >
            {['text', 'number', 'boolean'].map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </FormSelect>
          <label className="inline-flex items-center gap-2">
            <Checkbox
              checked={input.required}
              onChange={(e) =>
                change({
                  ...node,
                  config: {
                    inputs: node.config.inputs.map((v, j) =>
                      j === i ? { ...v, required: e.target.checked } : v,
                    ),
                  },
                })
              }
            />
            必填
          </label>
          <Button
            variant="outline"
            className="quiet"
            onClick={() =>
              change({
                ...node,
                config: { inputs: node.config.inputs.filter((_, j) => j !== i) },
              })
            }
          >
            删除
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        className="quiet"
        onClick={() =>
          change({
            ...node,
            config: {
              inputs: [
                ...node.config.inputs,
                {
                  name: 'input_' + (node.config.inputs.length + 1),
                  type: 'text',
                  required: false,
                },
              ],
            },
          })
        }
      >
        ＋ 输入字段
      </Button>
    </>
  )
}
