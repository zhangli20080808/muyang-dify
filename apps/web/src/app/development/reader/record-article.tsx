'use client'
import { Button } from '@/components/ui/button'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowRight, Link2, List } from 'lucide-react'
import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { toast } from 'sonner'
import records from '../../../generated/development.json'
import { Brand } from '../../../components/brand'
import styles from './article.module.css'
import { Code } from './code-block'

export const phaseRecords = {
  phase1: {
    title: '工程与数据基础',
    label: '第一期',
    description: '从账号、登录到工作空间。这里记录最初的 5 张表、认证方式和启动方法。',
    path: '/development/phase-1',
    markdown: records.phase1,
  },
  phase6: {
    title: '知识库检索',
    label: '第六期',
    description: '文档上传、向量入库、带来源检索与业务调用。',
    path: '/development/phase-6',
    markdown: records.phase6,
  },
  phase2: {
    title: '应用与工作流',
    label: '第二期',
    description: '从创建应用到保存流程。这里记录画布协议、权限和并发保存。',
    path: '/development/phase-2',
    markdown: records.phase2,
  },
  phase3: {
    title: '工作流执行',
    label: '第三期',
    description: '从提交运行到查看模型输出。这里记录 Worker、流式事件和调试历史。',
    path: '/development/phase-3',
    markdown: records.phase3,
  },
  phase4: {
    title: '模型服务',
    label: '第四期',
    description: '配置模型连接、测试调用，再在工作流节点中选用模型。这里记录权限、密钥和协议。',
    path: '/development/phase-4',
    markdown: records.phase4,
  },
  phase5: {
    title: '发布与调用',
    label: '第五期',
    description: '把已保存的草稿发布为固定版本，通过成员页面或应用 API Key 执行。',
    path: '/development/phase-5',
    markdown: records.phase5,
  },
  ui: {
    title: '前端 UI 升级',
    label: '界面与交互',
    description: '工作台、编辑器和开发文档的组件规范、主题与操作反馈。',
    path: '/development/ui-upgrade',
    markdown: records.uiUpgrade,
  },
} as const

export type RecordId = keyof typeof phaseRecords

export function isRecord(id: string): id is RecordId {
  return Object.hasOwn(phaseRecords, id)
}

const internalLinks: Record<string, string> = {
  '../knowledge-mvp-design.md': '/development/phase-6',
  '../api/phase-01.md': '/development#api',
  '../api/phase-02.md': '/development#api',
  '../api/phase-03.md': '/development#api',
  '../api/phase-04.md': '/development#api',
  '../api/phase-05.md': '/development#api',
  '../api/phase-06.md': '/development#api',
  '03-ui-upgrade.md': '/development/ui-upgrade',
  '03-workflow-execution-plan.md': '/development/phase-3/plan',
  '01-foundation.md': '/development#phase1',
  '02-apps-workflow-editor.md': '/development#phase2',
  '03-workflow-execution.md': '/development#phase3',
  '04-model-management.md': '/development#phase4',
  '05-publications.md': '/development#phase5',
  '06-knowledge.md': '/development#phase6',
  '../../apps/api/src/auth/README.md': '/development#auth-login',
  '../../apps/api/src/knowledge/README.md': '/development#knowledge-learning',
}

export function ArticleHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id}>
      <span data-heading-title>{children}</span>
      <Button
        variant="ghost"
        size="auto"
        type="button"
        className={styles.headingLink}
        aria-label={`复制章节链接：${typeof children === 'string' ? children : '本节'}`}
        title="复制章节链接"
        onClick={async () => {
          const url = new URL(window.location.href)
          url.hash = id
          try {
            await navigator.clipboard.writeText(url.href)
            toast.success('已复制章节链接')
          } catch {
            toast.error('复制失败，可从本页目录打开章节后复制地址')
          }
        }}
      >
        <Link2 size={16} aria-hidden="true" />
      </Button>
    </h2>
  )
}

export function ArticleFrame({ children, openApi }: { children: ReactNode; openApi?: string }) {
  const article = useRef<HTMLElement>(null)
  const [toc, setToc] = useState<{ id: string; title: string }[]>([])
  const [current, setCurrent] = useState('')
  useEffect(() => {
    const headings = Array.from(article.current?.querySelectorAll('h2[id]') ?? [])
    const hash = window.location.hash.slice(1)
    headings.find((heading) => heading.id === hash)?.scrollIntoView()
    setToc(
      headings.map((heading) => ({
        id: heading.id,
        title: heading.querySelector('[data-heading-title]')?.textContent ?? '',
      })),
    )
    const descending = [...headings].reverse()
    function updateCurrent() {
      const visible = descending.find((heading) => heading.getBoundingClientRect().top <= 130)
      setCurrent(visible?.id ?? headings[0]?.id ?? '')
    }
    updateCurrent()
    window.addEventListener('scroll', updateCurrent, { passive: true })
    window.addEventListener('resize', updateCurrent)
    return () => {
      window.removeEventListener('scroll', updateCurrent)
      window.removeEventListener('resize', updateCurrent)
    }
  }, [])

  return (
    <div className={`development-docs ${styles.reader}`}>
      {!!toc.length && (
        <details className={styles.mobileToc}>
          <summary>
            <List size={16} aria-hidden="true" />
            本页目录
          </summary>
          <nav aria-label="本页目录">
            {toc.map((item) => (
              <a
                key={item.id}
                href={'#' + item.id}
                aria-current={current === item.id ? 'location' : undefined}
              >
                {item.title}
              </a>
            ))}
          </nav>
        </details>
      )}
      <article ref={article} className={styles.article} aria-label="开发记录正文">
        {children}
      </article>
      {!!toc.length && (
        <aside className={styles.toc}>
          <nav aria-label="本页目录">
            <strong>
              <List size={15} aria-hidden="true" />
              本页目录
            </strong>
            {toc.map((item) => (
              <a
                key={item.id}
                href={'#' + item.id}
                aria-current={current === item.id ? 'location' : undefined}
              >
                {item.title}
              </a>
            ))}
          </nav>
          {openApi && (
            <a className={styles.tocDownload} href={openApi} download>
              <ArrowDown size={14} /> 下载 OpenAPI
            </a>
          )}
        </aside>
      )}
    </div>
  )
}

export function RecordArticle({
  markdown,
  anchorPrefix = '',
  headingIds,
  openApi,
}: {
  markdown: string
  anchorPrefix?: string
  headingIds?: Readonly<Record<string, string>>
  openApi?: string
}) {
  return (
    <ArticleFrame key={markdown} openApi={openApi}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url) => defaultUrlTransform(internalLinks[url] ?? url)}
        components={{
          a: ({ href, children }) => {
            if (anchorPrefix === 'auth-login/' && href?.endsWith('.ts') && !href.includes(':')) {
              const path = href.startsWith('../../../../')
                ? href.slice('../../../../'.length)
                : 'apps/api/src/auth/' + href
              return <code title={path}>{children}</code>
            }
            return <a href={href}>{children}</a>
          },
          h1: () => null,
          h2: ({ node, children }) => {
            const name = typeof children === 'string' ? children : ''
            const id =
              anchorPrefix + (headingIds?.[name] ?? `section-${node?.position?.start.line}`)
            return <ArticleHeading id={id}>{children}</ArticleHeading>
          },
          pre: ({ node }) => {
            const code = node?.children.find(
              (child) => child.type === 'element' && child.tagName === 'code',
            )
            if (code?.type !== 'element') return null
            const language = String([code.properties.className].flat()[0] ?? 'text').replace(
              /^language-/,
              '',
            )
            const text = code.children
              .map((child) => (child.type === 'text' ? child.value : ''))
              .join('')
            return <Code text={text.replace(/\n$/, '')} language={language} />
          },
          table: ({ children }) => (
            <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="表格">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {markdown}
      </Markdown>
    </ArticleFrame>
  )
}

export function RecordHeader({ id, standalone = false }: { id: RecordId; standalone?: boolean }) {
  const record = phaseRecords[id]
  return (
    <header className={styles.recordHeader}>
      <div className={styles.kicker}>
        <span />
        {record.label}
      </div>
      <h1>{record.title}</h1>
      <p>{record.description}</p>
      <div className={styles.actions}>
        {id.startsWith('phase') && (
          <a href={`/openapi/phase-0${id.slice(-1)}.json`}>
            <ArrowDown size={15} aria-hidden="true" />
            本期 OpenAPI
          </a>
        )}
        {standalone ? (
          <a href={`/development#${id}`}>
            返回开发记录 <ArrowRight size={15} aria-hidden="true" />
          </a>
        ) : (
          <a href={record.path}>
            独立阅读 <ArrowRight size={15} aria-hidden="true" />
          </a>
        )}
      </div>
    </header>
  )
}

export function StandaloneRecord({ id }: { id: RecordId }) {
  return (
    <main className={styles.standalone}>
      <Brand caption="开发记录" />
      <RecordHeader id={id} standalone />
      <RecordArticle
        markdown={phaseRecords[id].markdown}
        openApi={id.startsWith('phase') ? `/openapi/phase-0${id.slice(-1)}.json` : undefined}
      />
    </main>
  )
}
