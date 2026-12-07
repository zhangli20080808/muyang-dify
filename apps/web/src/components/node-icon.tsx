import { Play, Sparkles, Globe, GitBranch, BookOpen, Flag } from 'lucide-react'
import type { NodeKind } from '@zhiliu/workflow-schema'
const icons = {
  start: Play,
  llm: Sparkles,
  http: Globe,
  condition: GitBranch,
  knowledge: BookOpen,
  end: Flag,
}
export function NodeIcon({ kind }: { kind: NodeKind }) {
  const Icon = icons[kind]
  return (
    <span className={`node-icon node-icon-${kind}`}>
      <Icon size={16} />
    </span>
  )
}
