import type { WorkflowNode } from '@zhiliu/workflow-schema'
import type { Node, NodeChange } from '@xyflow/react'

type Dimensions = { width: number; height: number }
export type Measurements = ReadonlyMap<string, Dimensions>

// React Flow 会在节点尺寸变化时发出 dimensions 事件。按 ID 存在画布侧，
// 这样节点在拖动、编辑或撤销后替换了对象，也能沿用最近一次测量值。
export function updateMeasurements(previous: Measurements, changes: NodeChange[]): Measurements {
  let next: Map<string, Dimensions> | undefined
  for (const change of changes) {
    if (change.type === 'remove') {
      if ((next ?? previous).has(change.id)) {
        next ??= new Map(previous)
        next.delete(change.id)
      }
      continue
    }
    if (change.type !== 'dimensions' || !change.dimensions) continue
    const { width, height } = change.dimensions
    if (!(width > 0 && height > 0)) continue
    const current = (next ?? previous).get(change.id)
    if (current?.width === width && current.height === height) continue
    next ??= new Map(previous)
    next.set(change.id, { width, height })
  }
  return next ?? previous
}

// WeakMap 只缓存不可变节点的显示对象，旧草稿失去引用后可回收。
export function createNodeMapper(canEdit: boolean, selected: boolean) {
  const cache = new WeakMap<WorkflowNode, Node>()
  return (node: WorkflowNode, measurements: Measurements) => {
    const measured = measurements.get(node.id)
    const previous = cache.get(node)
    if (previous && previous.measured === measured) return previous
    const display = {
      id: node.id,
      type: 'workflow',
      position: node.position,
      measured,
      data: { node },
      selected,
      deletable: canEdit && node.kind !== 'start' && node.kind !== 'end',
    }
    cache.set(node, display)
    return display
  }
}
