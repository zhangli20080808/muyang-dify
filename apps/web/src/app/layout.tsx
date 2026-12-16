import { QueryProvider } from '../components/query-provider'
import './globals.css'
import { Toaster } from '../components/ui/toaster'
import { ThemeProvider } from '../components/theme-provider'
export const metadata = { title: '沐阳 AI · 工作台', description: '织流 AI 开发版本' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <QueryProvider>{children}</QueryProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
