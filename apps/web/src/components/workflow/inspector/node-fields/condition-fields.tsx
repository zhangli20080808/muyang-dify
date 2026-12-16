import { Input } from '../../../ui/input'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { type WorkflowNode } from '@zhiliu/workflow-schema'
import { refSelect, type VariableOptions } from './fields'

export function ConditionFields({
  node,
  change,
  options,
}: {
  node: Extract<WorkflowNode, { kind: 'condition' }>
  change: (node: WorkflowNode) => void
  options: VariableOptions
}) {
  return (
    <>
      <label>
        比较变量
        {refSelect(options, node.config.ref, (ref) => {
          const type = options.find((o) => JSON.stringify(o.ref) === JSON.stringify(ref))?.type
          change({
            ...node,
            config: {
              ...node.config,
              ref,
              value: type === 'number' ? 0 : type === 'boolean' ? false : '',
            },
          })
        })}
      </label>
      <label>
        比较运算
        <FormSelect
          value={node.config.operator}
          onValueChange={(nextValue) =>
            change({
              ...node,
              config: {
                ...node.config,
                operator: nextValue as typeof node.config.operator,
              },
            })
          }
        >
          {['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains'].map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </FormSelect>
      </label>
      <label>
        比较值
        {typeof node.config.value === 'boolean' ? (
          <FormSelect
            value={String(node.config.value)}
            onValueChange={(nextValue) =>
              change({ ...node, config: { ...node.config, value: nextValue === 'true' } })
            }
          >
            <SelectItem value="true">true</SelectItem>
            <SelectItem value="false">false</SelectItem>
          </FormSelect>
        ) : (
          <Input
            type={typeof node.config.value === 'number' ? 'number' : 'text'}
            value={String(node.config.value)}
            onChange={(e) =>
              change({
                ...node,
                config: {
                  ...node.config,
                  value:
                    typeof node.config.value === 'number' ? Number(e.target.value) : e.target.value,
                },
              })
            }
          />
        )}
      </label>
      <small>画布右侧分别提供 true / false 出口。</small>
    </>
  )
}
