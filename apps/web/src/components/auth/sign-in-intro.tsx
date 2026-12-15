import { Brand } from '../brand'
import { ArrowRight, Play, Sparkles, Flag } from 'lucide-react'

export function SignInIntro() {
  return (
    <section className="intro">
      <Brand />
      <div className="intro-copy">
        <span className="eyebrow">沐阳 AI 工作空间</span>
        <h1>
          从一份文档
          <br />
          到可追问的知识库
        </h1>
        <p>
          用工作流连接检索与生成，
          <br />
          在每次回答中核对来源。
        </p>
        <div className="auth-flow">
          <span>
            <Play size={14} />
            提问
          </span>
          <ArrowRight size={16} />
          <span>
            <Sparkles size={14} />
            检索与生成
          </span>
          <ArrowRight size={16} />
          <span>
            <Flag size={14} />
            引用
          </span>
        </div>
      </div>
      <small>
        <a href="/learn">浏览全栈学习目录 →</a>
      </small>
      <div className="auth-orbit" aria-hidden="true" />
    </section>
  )
}
