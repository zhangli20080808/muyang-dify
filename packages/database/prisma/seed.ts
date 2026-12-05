import { db } from '../src/index'
import { hashPassword } from '@zhiliu/security'
async function seed() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    password = process.env.ADMIN_PASSWORD
  if (!email || !password || password.length < 12)
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters)')
  const passwordHash = await hashPassword(password)
  await db.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      update: {},
      create: { email, name: '管理员', passwordHash },
    })
    const workspace = await tx.workspace.upsert({
      where: { id: 'workspace_default' },
      update: {},
      create: { id: 'workspace_default', name: '产品研发团队' },
    })
    await tx.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
      update: {},
      create: { workspaceId: workspace.id, userId: user.id, role: 'owner' },
    })
  })
  console.log(
    'Administrator and default workspace initialized; existing passwords and roles preserved.',
  )
}
seed()
  .catch(() => {
    console.error('Initialization failed; check local environment and database.')
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
