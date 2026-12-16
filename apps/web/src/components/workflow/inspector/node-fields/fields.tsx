import { Input } from '../../../ui/input'
import { Textarea } from '../../../ui/textarea'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { declaredOutputs, upstream, type Definition, type Reference } from '@zhiliu/workflow-schema'

export function upstreamOptions(definition: Definition, nodeId: string) {
  const upstreamNodes = upstream(definition, nodeId)
  return definition.nodes
    .filter((n) => upstreamNodes.has(n.id))
    .flatMap((n) =>
      declaredOutputs(n).map((o) => ({
        ref: { nodeId: n.id, field: o.name },
        label: `${n.label} · ${o.name} (${o.type})`,
        type: o.type,
      })),
    )
}
export type VariableOptions = ReturnType<typeof upstreamOptions>
export function refSelect(
  options: VariableOptions,
  ref: Reference | null,
  set: (ref: Reference | null) => void,
) {
  return (
    <FormSelect
      placeholder="请选择上游变量"
      clearable
      aria-label="上游变量"
      value={ref ? JSON.stringify({ nodeId: ref.nodeId, field: ref.field }) : ''}
      onValueChange={(nextValue) => set(nextValue ? JSON.parse(nextValue) : null)}
    >
      {options.map((o) => (
        <SelectItem key={JSON.stringify(o.ref)} value={JSON.stringify(o.ref)}>
          {o.label}
        </SelectItem>
      ))}
    </FormSelect>
  )
}
export function field(label: string, value: string, update: (value: string) => void, area = false) {
  return (
    <label>
      {label}
      {area ? (
        <Textarea value={value} onChange={(e) => update(e.target.value)} />
      ) : (
        <Input value={value} onChange={(e) => update(e.target.value)} />
      )}
    </label>
  )
}
