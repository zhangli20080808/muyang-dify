import { useId } from 'react'

type Node = { id: string; label: string; detail: string; x: number; y: number }
type Edge = { from: string; to: string; label: string; x: number; y: number }
const nodes: Node[] = [
  { id: 'browser', label: '浏览器', detail: '工作台与开发文档', x: 18, y: 30 },
  { id: 'web', label: 'Web', detail: '页面 / 同源 API 代理', x: 250, y: 30 },
  { id: 'api', label: 'NestJS API', detail: '认证 / 业务接口', x: 482, y: 30 },
  { id: 'postgres', label: 'PostgreSQL', detail: '业务数据 / 任务 / 原文', x: 482, y: 190 },
  { id: 'worker', label: 'Worker', detail: '工作流运行 / 文档入库', x: 250, y: 190 },
  { id: 'qdrant', label: 'Qdrant', detail: '切片向量索引', x: 18, y: 350 },
  { id: 'models', label: '模型服务', detail: '嵌入 / 答案生成', x: 482, y: 350 },
]
const edges: Edge[] = [
  { from: 'browser', to: 'web', label: '页面与请求', x: 195, y: 58 },
  { from: 'web', to: 'api', label: 'API 请求', x: 427, y: 58 },
  { from: 'api', to: 'postgres', label: '读写业务与任务', x: 660, y: 151 },
  { from: 'worker', to: 'postgres', label: '领取任务 / 写入结果', x: 427, y: 218 },
  { from: 'worker', to: 'qdrant', label: '写入 / 检索向量', x: 195, y: 317 },
  { from: 'worker', to: 'models', label: '调用模型', x: 427, y: 365 },
]
const center = (id: string) => {
  const node = nodes.find((item) => item.id === id)!
  return { x: node.x + 100, y: node.y + 39 }
}
export function ArchitectureDiagram() {
  const id = useId()
  return (
    <figure className="my-5">
      <div
        className="overflow-x-auto rounded-xl border border-border bg-card p-3"
        tabIndex={0}
        role="region"
        aria-label="系统架构图"
      >
        <svg
          viewBox="0 0 700 450"
          className="block w-full min-w-[560px] text-foreground"
          role="img"
          aria-labelledby={id + '-title'}
          aria-describedby={id + '-desc'}
        >
          <title id={id + '-title'}>系统架构和数据流</title>
          <desc id={id + '-desc'}>
            浏览器访问 Web，Web 将 API 请求转发给 NestJS API。API 使用 PostgreSQL，Worker 从
            PostgreSQL 领取任务，并调用模型服务和 Qdrant。
          </desc>
          <defs>
            <marker id={id} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M1 1 7 4 1 7" fill="none" stroke="var(--primary)" />
            </marker>
          </defs>
          {edges.map(({ from, to, label, x, y }) => {
            const a = center(from),
              b = center(to)
            const dx = b.x - a.x,
              dy = b.y - a.y
            const scale = Math.max(Math.abs(dx) / 105, Math.abs(dy) / 44)
            return (
              <g key={from + to}>
                <line
                  x1={a.x + dx / scale}
                  y1={a.y + dy / scale}
                  x2={b.x - dx / scale}
                  y2={b.y - dy / scale}
                  stroke="var(--primary)"
                  strokeWidth="1.5"
                  markerEnd={`url(#${id})`}
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--foreground)"
                  paintOrder="stroke"
                  stroke="var(--card)"
                  strokeWidth="5"
                  strokeLinejoin="round"
                >
                  {label}
                </text>
              </g>
            )
          })}
          {nodes.map((node) => (
            <g key={node.id}>
              <rect
                x={node.x}
                y={node.y}
                width="200"
                height="78"
                rx="12"
                fill="var(--muted)"
                stroke="var(--border)"
              />
              <text
                x={node.x + 100}
                y={node.y + 32}
                textAnchor="middle"
                fontSize="17"
                fontWeight="650"
                fill="currentColor"
              >
                {node.label}
              </text>
              <text
                x={node.x + 100}
                y={node.y + 55}
                textAnchor="middle"
                fontSize="12"
                fill="var(--muted-foreground)"
              >
                {node.detail}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <figcaption className="mt-2 text-sm text-muted-foreground">
        Worker 使用数据库任务记录协调执行，原文保存在 PostgreSQL，向量索引保存在 Qdrant。
      </figcaption>
    </figure>
  )
}
