import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { NativeSelect } from '../../../ui/native-select'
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
          <NativeSelect
            aria-label="输入类型"
            value={input.type}
            onChange={(e) =>
              change({
                ...node,
                config: {
                  inputs: node.config.inputs.map((v, j) =>
                    j === i ? { ...v, type: e.target.value as typeof v.type } : v,
                  ),
                },
              })
            }
          >
            {['text', 'number', 'boolean'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </NativeSelect>
          <label>
            <Input
              type="checkbox"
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
