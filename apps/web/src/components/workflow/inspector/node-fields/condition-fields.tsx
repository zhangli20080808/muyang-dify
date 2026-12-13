import { Input } from '../../../ui/input'
import { NativeSelect } from '../../../ui/native-select'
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
        <NativeSelect
          value={node.config.operator}
          onChange={(e) =>
            change({
              ...node,
              config: {
                ...node.config,
                operator: e.target.value as typeof node.config.operator,
              },
            })
          }
        >
          {['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'contains'].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </NativeSelect>
      </label>
      <label>
        比较值
        {typeof node.config.value === 'boolean' ? (
          <NativeSelect
            value={String(node.config.value)}
            onChange={(e) =>
              change({ ...node, config: { ...node.config, value: e.target.value === 'true' } })
            }
          >
            <option>true</option>
            <option>false</option>
          </NativeSelect>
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
