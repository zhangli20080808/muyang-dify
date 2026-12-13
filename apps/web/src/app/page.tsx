'use client'
import '../components/auth/auth.css'
import Workbench from '../components/workbench'
import { SignInIntro } from '../components/auth/sign-in-intro'
import { SignInForm } from '../components/auth/sign-in-form'
import { useSignIn } from '../components/auth/use-sign-in'

export default function Page() {
  const auth = useSignIn()
  const { loading, leaving, me, spaces, logout } = auth
  if (loading || leaving) return <main className="loading">正在连接工作空间…</main>
  if (!me)
    return (
      <main className="login">
        <SignInIntro />
        <SignInForm auth={auth} />
      </main>
    )
  return <Workbench spaces={spaces} name={me.user.name} email={me.user.email} logout={logout} />
}
