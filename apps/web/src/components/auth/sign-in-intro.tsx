import { Brand } from '../brand'
import { ArrowRight, Play, Sparkles, Flag } from 'lucide-react'

export function SignInIntro() {
  return (
    <section className="intro">
      <Brand />
      <div className="intro-copy">
        <span className="eyebrow">BUILD WITH INTELLIGENCE</span>
        <h1>
          让想法，
          <br />
          成为可运行的应用。
        </h1>
        <p>
          连接模型、知识与业务流程。
          <br />
          从一个工作空间开始。
        </p>
        <div className="auth-flow">
          <span>
            <Play size={14} />
            开始
          </span>
          <ArrowRight size={16} />
          <span>
            <Sparkles size={14} />
            大模型
          </span>
          <ArrowRight size={16} />
          <span>
            <Flag size={14} />
            输出
          </span>
        </div>
      </div>
      <small>从想法到应用，每一步清晰可见。</small>
      <div className="auth-orbit" aria-hidden="true" />
    </section>
  )
}
