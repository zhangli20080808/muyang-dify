import './globals.css'
import { ThemeProvider } from '../components/theme-provider'
export const metadata = { title: '织流 AI · 工作台', description: '织流 AI 开发版本' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
