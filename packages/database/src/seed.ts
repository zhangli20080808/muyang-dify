import { createDatabase, User, Workspace, WorkspaceMember } from './index'
import { hashPassword } from '@zhiliu/security'
const db = createDatabase()
async function seed() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    password = process.env.ADMIN_PASSWORD
  if (!email || !password || password.length < 12)
    throw new Error('Set administrator credentials in .env')
  const passwordHash = await hashPassword(password)
  await db.initialize()
  await db.transaction(async (manager) => {
    const users = manager.getRepository(User),
      spaces = manager.getRepository(Workspace),
      members = manager.getRepository(WorkspaceMember)
    let user = await users.findOneBy({ email })
    if (!user) user = await users.save(users.create({ email, name: '管理员', passwordHash }))
    let workspace = await spaces.findOneBy({ id: 'workspace_default' })
    if (!workspace)
      workspace = await spaces.save(
        spaces.create({ id: 'workspace_default', name: '产品研发团队' }),
      )
    if (!(await members.existsBy({ workspaceId: workspace.id, userId: user.id })))
      await members.save(
        members.create({ workspaceId: workspace.id, userId: user.id, role: 'owner' }),
      )
  })
  console.log('Administrator and workspace initialized; existing passwords and roles preserved.')
}
seed()
  .catch(() => {
    console.error('Database initialization failed; check local configuration.')
    process.exitCode = 1
  })
  .finally(async () => {
    if (db.isInitialized) await db.destroy()
  })
