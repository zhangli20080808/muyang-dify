'use client'
import { useState } from 'react'
import records from '../../../generated/development.json'
import { Brand } from '../../../components/brand'
import { Button } from '../../../components/ui/button'
export default function PhaseFive() {
  const sections = records.phase5.split(/^## /m),
    [tab, setTab] = useState(1)
  return (
    <main className="doc-page">
      <Brand />
      <a className="my-5 block" href="/development#phase5">
        ← 全部开发记录
      </a>
      <h1>第五期 · 应用发布与调用</h1>
      <div className="my-6 grid gap-6 md:grid-cols-[190px_minmax(0,1fr)]">
        <nav aria-label="第五期章节" className="flex flex-wrap gap-2 md:flex-col">
          {sections.slice(1).map((s, i) => (
            <Button
              key={i}
              variant={tab === i + 1 ? 'secondary' : 'ghost'}
              className="justify-start"
              aria-current={tab === i + 1 ? 'page' : undefined}
              onClick={() => setTab(i + 1)}
            >
              {s.split('\n')[0]}
            </Button>
          ))}
        </nav>
        <article className="min-w-0">
          <pre className="whitespace-pre-wrap break-words rounded-xl border bg-card p-6 text-sm leading-7">
            {sections[tab]}
          </pre>
        </article>
      </div>
    </main>
  )
}
