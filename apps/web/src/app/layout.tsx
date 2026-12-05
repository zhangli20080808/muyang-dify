import './globals.css'
export const metadata = { title: '织流 AI · 工作台', description: '织流 AI 开发版本' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
