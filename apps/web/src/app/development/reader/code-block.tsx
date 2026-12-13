'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../components/ui/tabs'
import styles from './article.module.css'

const languages: Readonly<Record<string, string>> = {
  ts: 'typescript',
  typescript: 'typescript',
  json: 'json',
  bash: 'shellscript',
  sh: 'shellscript',
  shell: 'shellscript',
  shellscript: 'shellscript',
  sql: 'sql',
}

function inferLanguage(text: string) {
  if (/^\s*[{[]/.test(text)) {
    try {
      JSON.parse(text)
      return 'json'
    } catch {}
  }
  if (/^\s*(SELECT|INSERT|UPDATE|CREATE TABLE|DELETE FROM)\b/i.test(text)) return 'sql'
  if (/^(?:\s*(?:#.*\n))*\s*(?:pnpm|curl|docker|export|cd|git)\s/m.test(text)) return 'bash'
  return 'text'
}

export function Code({
  text,
  language = inferLanguage(text),
  label = language,
}: {
  text: string
  language?: string
  label?: string
}) {
  const lang = languages[language.toLowerCase()]
  const [highlighted, setHighlighted] = useState<{ text: string; lang: string; html: string }>()
  const [copyState, setCopyState] = useState<'idle' | 'pending' | 'done' | 'error'>('idle')
  const copying = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    if (!lang) return
    let current = true
    void import('./highlight')
      .then(({ highlight }) => highlight(text, lang))
      .then((html) => {
        if (current) setHighlighted({ text, lang, html })
      })
      .catch(() => {
        /* Plain text remains available when highlighting cannot load. */
      })
    return () => {
      current = false
    }
  }, [text, lang])
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    if (copying.current) return
    copying.current = true
    clearTimeout(timer.current)
    setCopyState('pending')
    try {
      await navigator.clipboard.writeText(text)
      toast.success('已复制代码')
      setCopyState('done')
    } catch {
      toast.error('复制失败，请手动选择代码')
      setCopyState('error')
    } finally {
      copying.current = false
      timer.current = setTimeout(() => setCopyState('idle'), 2000)
    }
  }

  const html = highlighted?.text === text && highlighted.lang === lang ? highlighted.html : null
  const lines = text.split('\n')
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeBar}>
        <span className="min-w-0 break-all font-mono">{label === 'text' ? '文本' : label}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void copy()}
          disabled={copyState === 'pending'}
        >
          {copyState === 'done' ? <Check aria-hidden /> : <Copy aria-hidden />}
          {{ idle: '复制', pending: '复制中…', done: '已复制', error: '重试复制' }[copyState]}
        </Button>
      </div>
      {html ? (
        <div
          className={styles.highlighted}
          role="region"
          aria-label={label}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <pre className={styles.highlighted} tabIndex={0} aria-label={label}>
          <code>
            {lines.map((line, i) => (
              <span className="line" key={i}>
                {line || ' '}
                {i < lines.length - 1 ? '\n' : ''}
              </span>
            ))}
          </code>
        </pre>
      )}
    </div>
  )
}

export type CodeExample = {
  id: string
  title: string
  text: string
  language?: string
  label?: string
}

export function CodeTabs({ examples, label }: { examples: readonly CodeExample[]; label: string }) {
  return (
    <Tabs defaultValue={examples[0].id}>
      <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1" aria-label={label}>
        {examples.map((item) => (
          <TabsTrigger key={item.id} value={item.id}>
            {item.title}
          </TabsTrigger>
        ))}
      </TabsList>
      {examples.map((item) => (
        <TabsContent key={item.id} value={item.id}>
          <Code text={item.text} language={item.language} label={item.label} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
