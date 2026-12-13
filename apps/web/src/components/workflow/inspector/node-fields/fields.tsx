import { Input } from '../../../ui/input'
import { Textarea } from '../../../ui/textarea'
import { NativeSelect } from '../../../ui/native-select'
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
    <NativeSelect
      aria-label="上游变量"
      value={ref ? JSON.stringify({ nodeId: ref.nodeId, field: ref.field }) : ''}
      onChange={(e) => set(e.target.value ? JSON.parse(e.target.value) : null)}
    >
      <option value="">请选择上游变量</option>
      {options.map((o) => (
        <option key={JSON.stringify(o.ref)} value={JSON.stringify(o.ref)}>
          {o.label}
        </option>
      ))}
    </NativeSelect>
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
