import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { type WorkflowNode } from '@zhiliu/workflow-schema'
import { refSelect, type VariableOptions } from './fields'

export function EndFields({
  node,
  change,
  options,
}: {
  node: Extract<WorkflowNode, { kind: 'end' }>
  change: (node: WorkflowNode) => void
  options: VariableOptions
}) {
  return (
    <>
      <h3>最终输出映射</h3>
      {node.config.outputs.map((output, i) => (
        <div className="output-row" key={i}>
          <Input
            aria-label="输出名称"
            value={output.name}
            onChange={(e) =>
              change({
                ...node,
                config: {
                  outputs: node.config.outputs.map((v, j) =>
                    j === i ? { ...v, name: e.target.value } : v,
                  ),
                },
              })
            }
          />
          <FormSelect
            aria-label="输出类型"
            value={output.type}
            onValueChange={(nextValue) =>
              change({
                ...node,
                config: {
                  outputs: node.config.outputs.map((v, j) =>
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
          {refSelect(options, output.ref, (ref) =>
            change({
              ...node,
              config: {
                outputs: node.config.outputs.map((v, j) => (j === i ? { ...v, ref } : v)),
              },
            }),
          )}
          <Button
            variant="outline"
            className="quiet"
            onClick={() =>
              change({
                ...node,
                config: { outputs: node.config.outputs.filter((_, j) => j !== i) },
              })
            }
          >
            删除输出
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
              outputs: [
                ...node.config.outputs,
                { name: 'output_' + (node.config.outputs.length + 1), type: 'text', ref: null },
              ],
            },
          })
        }
      >
        ＋ 输出字段
      </Button>
    </>
  )
}
