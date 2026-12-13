import { Badge } from '../../ui/badge'
import { CircleCheck } from 'lucide-react'
import type { Definition } from '@zhiliu/workflow-schema'
import { runStatusLabels as names, type Run } from './run-types'

export function WorkflowRunResult({
  run,
  definition,
}: {
  run: Run | null
  definition: Definition
}) {
  if (!run) return null
  return (
    <div>
      <p>
        状态：{names[run.status] ?? run.status}
        {run.errorCode ? ' · ' + run.errorCode : ''}
      </p>
      {run.nodes?.map((n) => (
        <div className="run-node" key={n.nodeId}>
          <strong>{definition.nodes.find((x) => x.id === n.nodeId)?.label ?? n.nodeId}</strong>
          <Badge variant="secondary" className={`run-status run-status-${n.status}`}>
            {names[n.status] ?? n.status}
          </Badge>
          {n.errorCode && <p className="error">{n.errorCode}</p>}
          {n.output && <pre>{JSON.stringify(n.output, null, 2)}</pre>}
          {n.usage && <small>Token：{JSON.stringify(n.usage)}</small>}
        </div>
      ))}
      {run.output && (
        <>
          <h3 className="flex items-center gap-2">
            <CircleCheck size={15} className="text-emerald-600" />
            最终输出
          </h3>
          <pre>{JSON.stringify(run.output, null, 2)}</pre>
        </>
      )}
    </div>
  )
}
