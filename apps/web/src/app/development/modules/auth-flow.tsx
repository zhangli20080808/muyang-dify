import { useId } from 'react'
import { Database, Fingerprint, ShieldCheck } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../components/ui/tabs'
import { LearningCallout } from './learning-ui'

const lanes = [120, 360, 600]
const actors = ['浏览器', 'NestJS API', 'PostgreSQL']
const actorsDetail = ['sessionStorage', 'Passport Local / JWT', 'User / Session']
const flows = [
  {
    id: 'login',
    title: '邮箱密码登录',
    steps: [
      { from: 0, to: 1, label: '提交邮箱和密码' },
      { from: 1, to: 2, label: '查询账号与密码摘要' },
      { from: 2, to: 1, label: '返回用户记录' },
      { from: 1, to: 2, label: '验证密码后写入会话' },
      { from: 1, to: 0, label: '返回 JWT 与用户信息' },
    ],
  },
  {
    id: 'jwt',
    title: 'Bearer JWT 鉴权',
    steps: [
      { from: 0, to: 1, label: 'Authorization: Bearer <token>' },
      { from: 1, to: 2, label: '验签后按令牌摘要查询会话' },
      { from: 2, to: 1, label: '返回会话和用户' },
      { from: 1, to: 0, label: '会话有效时继续处理请求' },
    ],
  },
  {
    id: 'logout',
    title: '退出立即撤销',
    steps: [
      { from: 0, to: 1, label: '携带 JWT 请求退出' },
      { from: 1, to: 2, label: '验证身份后删除当前会话' },
      { from: 1, to: 0, label: '204，无响应体' },
      { from: 0, to: 1, label: '再次携带原来的 JWT' },
      { from: 1, to: 0, label: '会话已删除，返回 401' },
    ],
  },
] as const

function Sequence({ flow }: { flow: (typeof flows)[number] }) {
  const marker = useId()
  const height = 97 + flow.steps.length * 53
  return (
    <div
      className="overflow-x-auto rounded-xl border border-border bg-card p-2"
      tabIndex={0}
      role="region"
      aria-label={flow.title}
    >
      <svg
        viewBox={`0 0 720 ${height}`}
        className="block w-full min-w-[470px] text-foreground"
        role="img"
        aria-label={flow.title + '时序图'}
      >
        <title>{flow.title}</title>
        <desc>
          {flow.steps
            .map(({ from, to, label }) => `${actors[from]}到${actors[to]}，${label}`)
            .join('。')}
        </desc>
        <defs>
          <marker id={marker} markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
            <path d="M0 1 8 5 0 9" fill="none" stroke="currentColor" className="text-primary" />
          </marker>
        </defs>
        {lanes.map((x, i) => (
          <g key={x}>
            <rect
              x={x - 92}
              y="14"
              width="184"
              height="60"
              rx="12"
              fill="var(--muted)"
              stroke="var(--border)"
            />
            <text
              x={x}
              y="40"
              textAnchor="middle"
              fontSize="17"
              fontWeight="650"
              fill="currentColor"
            >
              {actors[i]}
            </text>
            <text x={x} y="60" textAnchor="middle" fontSize="13" fill="var(--muted-foreground)">
              {actorsDetail[i]}
            </text>
            <path
              d={`M${x} 75V${height - 12}`}
              stroke="var(--border)"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
          </g>
        ))}
        {flow.steps.map(({ from, to, label }, i) => {
          const y = 119 + 53 * i
          return (
            <g key={label}>
              <text
                x={(lanes[from] + lanes[to]) / 2}
                y={y - 12}
                textAnchor="middle"
                fontSize="14"
                fill="currentColor"
              >
                {label}
              </text>
              <line
                x1={lanes[from]}
                x2={lanes[to]}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-primary"
                strokeWidth="1.6"
                markerEnd={`url(#${marker})`}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function AuthFlow() {
  return (
    <>
      <Tabs defaultValue="login">
        <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1" aria-label="认证时序">
          {flows.map((flow) => (
            <TabsTrigger key={flow.id} value={flow.id}>
              {flow.title}
            </TabsTrigger>
          ))}
        </TabsList>
        {flows.map((flow) => (
          <TabsContent key={flow.id} value={flow.id}>
            <Sequence flow={flow} />
          </TabsContent>
        ))}
      </Tabs>
      <div className="mt-4 grid gap-3">
        <LearningCallout icon={<ShieldCheck size={18} />} title="签名与会话各验证一件事">
          JWT 签名和有效期用于校验令牌，Session 中的摘要用于确认服务端仍接受该令牌。
        </LearningCallout>
        <LearningCallout icon={<Database size={18} />} title="退出删除当前会话">
          同一个令牌即使还在有效期内，也会因为查不到会话而收到 401。
        </LearningCallout>
        <LearningCallout icon={<Fingerprint size={18} />} title="浏览器在当前标签页持有令牌">
          前端以 sessionStorage 保留刷新后的登录状态，API 客户端主动设置 Authorization
          请求头。关闭标签页后需要重新登录。
        </LearningCallout>
      </div>
    </>
  )
}
