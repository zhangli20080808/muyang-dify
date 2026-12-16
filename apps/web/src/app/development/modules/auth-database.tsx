import { Disclosure } from '@/components/ui/disclosure'
import { Database } from 'lucide-react'
import records from '../../../generated/development.json'
import { LearningRelation, LearningTable } from './learning-database'
import { LearningCallout } from './learning-ui'

export const authTableNames = ['User', 'Session', 'Workspace', 'WorkspaceMember']

const useByField: Record<string, string> = {
  'User.email': '注册写入，登录按邮箱查找',
  'User.passwordHash': '注册存摘要，登录时比较',
  'Session.id': '退出时按 ID 删除',
  'Session.tokenHash': '登录写入，鉴权按摘要查找',
  'Session.userId': '登录时关联账号，鉴权核对令牌主体',
  'Session.expiresAt': '签发时设置，鉴权与清理时检查',
}

export function AuthDatabase() {
  const relation = records.foreignKeys.find(
    ({ from, to }) => from === 'Session.userId' && to === 'User.id',
  )
  return (
    <>
      {relation && <LearningRelation relation={relation} />}
      <LearningTable useByField={useByField} name="User" />
      <LearningTable useByField={useByField} name="Session" />
      <Disclosure
        className="mt-4 rounded-xl border border-border bg-card p-4"
        title="查看注册涉及的工作空间与成员关系"
      >
        <LearningTable useByField={useByField} name="Workspace" />
        <LearningTable useByField={useByField} name="WorkspaceMember" />
      </Disclosure>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <LearningCallout icon={<Database size={18} />} title="注册事务">
          一起创建 User、Workspace、WorkspaceMember 和 Session。邮箱重复时，唯一约束触发回滚，返回
          409。
        </LearningCallout>
        <LearningCallout icon={<Database size={18} />} title="登录事务">
          清理请求携带的旧会话和该用户已过期的会话，再保存新 JWT 的 SHA-256 摘要。
        </LearningCallout>
      </div>
    </>
  )
}
