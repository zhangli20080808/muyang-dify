'use client'
import { Button } from '@/components/ui/button'
import { BookOpen, Database, Layers3, Rocket } from 'lucide-react'
import {
  FeatureLearning,
  features,
  featureChapters,
  type FeatureName,
} from './modules/feature-learning'
import { KnowledgeLearning, knowledgeChapters } from './modules/knowledge-learning'
import { AuthLearning, authChapters } from './modules/auth-learning'
import { RelatedLearning } from './modules/learning-ui'
import { DocSearch } from './reader/doc-search'
import { useEffect, useRef, useState } from 'react'
import styles from './records.module.css'
import { isRecord, phaseRecords, RecordArticle, RecordHeader } from './reader/record-article'
import records from '../../generated/development.json'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog'
import { Brand } from '../../components/brand'
import { OverviewSection } from './sections/overview-section'
import { DatabaseSection } from './sections/database-section'
import { ApiSection } from './sections/api-section'
import { StartupSection } from './sections/startup-section'
import { ArchitectureSection } from './sections/architecture-section'
import { ProgressSection } from './sections/progress-section'
const navGroups = [
  {
    title: '开始使用',
    icon: Rocket,
    entries: [
      ['overview', '项目总览'],
      ['startup', '本地启动'],
    ],
  },
  {
    title: '模块学习',
    icon: BookOpen,
    entries: [
      ['module-learning', '学习索引'],
      ['auth-login', '用户登录'],
      ['editor-state', '工作流状态管理'],
      ['knowledge-learning', '知识库'],
      ['knowledge-ui-learning', '知识库页面'],
      ...Object.entries(features).map(
        ([id, feature]) => [id + '-learning', feature.title] as const,
      ),
    ],
  },
  {
    title: '技术参考',
    icon: Database,
    entries: [
      ['architecture', '架构设计'],
      ['database', '数据库与表'],
      ['api', 'API 接口'],
    ],
  },
] as const
const stages = [
  ['progress', '开发过程'],
  ['phase1', '第一期 · 工程与数据基础'],
  ['phase2', '第二期 · 应用与工作流'],
  ['phase3', '第三期 · 工作流执行'],
  ['phase4', '第四期 · 模型服务'],
  ['phase5', '第五期 · 发布与调用'],
  ['phase6', '第六期 · 知识库'],
  ['ui', '前端 UI 升级'],
] as const
const sections = [...navGroups.flatMap((group) => [...group.entries]), ...stages]
const learningTopics = [
  {
    id: 'editor-state',
    title: '工作流状态管理',
    description: '从 Zustand 订阅到撤销、自动保存和冲突恢复。',
  },
  { id: 'auth-login', title: '用户登录', description: '从邮箱密码登录到 JWT 鉴权及退出撤销。' },
  {
    id: 'knowledge-learning',
    title: '知识库',
    description: '跟踪一份文件如何切片、转向量并参与问答。',
  },
  {
    id: 'knowledge-ui-learning',
    title: '知识库页面',
    description: '顺着列表、文档和检索界面阅读前端实现。',
  },
] as const

const featureNames = Object.keys(features) as FeatureName[]
const searchEntries = [
  ...featureNames.flatMap((name) =>
    featureChapters.map(([id, title]) => ({
      title: features[name].title + ' / ' + title,
      group: '模块章节',
      href: '#' + name + '-learning/' + id,
    })),
  ),
  ...sections.map(([id, title]) => ({ title, group: '文档', href: '#' + id })),
  ...authChapters.map(([id, title]) => ({
    title: '用户登录 / ' + title,
    group: '认证章节',
    href: '#auth-login/' + id,
  })),
  ...knowledgeChapters.map(([id, title]) => ({
    title: '知识库 / ' + title,
    group: '知识库章节',
    href: '#knowledge-learning/' + id,
  })),
  ...[
    ['knowledge-ui-learning', '知识库页面'],
    ...stages.flatMap(([id]) => (isRecord(id) ? [[id, phaseRecords[id].title]] : [])),
  ].flatMap(([id, title]) => {
    const markdown = isRecord(id) ? phaseRecords[id].markdown : records.knowledgeUiLearning
    return markdown.split('\n').flatMap((line, index) =>
      line.startsWith('## ')
        ? [
            {
              title: title + ' / ' + line.slice(3),
              group: '文档章节',
              href: '#' + id + '/section-' + (index + 1),
            },
          ]
        : [],
    )
  }),
]
export default function Development() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [stagesOpen, setStagesOpen] = useState(false)
  const main = useRef<HTMLElement>(null)
  const [active, setActive] = useState('overview')
  const [search, setSearch] = useState('')
  const [apiPhase, setApiPhase] = useState('all')
  const [tablePhase, setTablePhase] = useState('all')
  const [expanded, setExpanded] = useState('User')
  const [target, setTarget] = useState('')
  useEffect(() => {
    const sync = () => {
      const hash = location.hash.slice(1) || 'overview'
      const [id, arg] = hash.split('/')
      const section = sections.find(([key]) => key === id)
      setActive(section?.[0] ?? 'overview')
      setTarget(hash)
      if (stages.some(([key]) => key === id)) setStagesOpen(true)
      if (id === 'database' && /^(table|field)-/.test(arg ?? '')) {
        setExpanded(arg.replace(/^(table|field)-/, '').split('.')[0])
        setTablePhase('all')
        setSearch('')
      } else if (id === 'database' && records.tablePhases.some((p) => String(p.number) === arg)) {
        setTablePhase(arg)
      }
      if (id === 'api' && arg) {
        setSearch('')
        setApiPhase('all')
      }
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    if (!target.includes('/')) {
      if (target) window.scrollTo(0, 0)
      return
    }
    const frame = requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView())
    return () => cancelAnimationFrame(frame)
  }, [target, active, expanded, tablePhase, apiPhase])

  const navigate = (hash: string) => {
    const destination = hash.startsWith('#') ? hash : '#' + hash
    setSearch('')
    setMenuOpen(false)
    if (location.hash !== destination) location.hash = destination
    if (!destination.includes('/')) window.scrollTo(0, 0)
    else if (location.hash === destination)
      document.getElementById(destination.slice(1))?.scrollIntoView()
  }
  const select = (id: string) => {
    navigate(id)
    main.current?.focus({ preventScroll: true })
  }
  const navLink = ([id, label]: readonly [string, string]) => (
    <a
      key={id}
      href={'#' + id}
      aria-current={active === id ? 'page' : undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        select(id)
      }}
      className={active === id ? styles.active : undefined}
    >
      {label}
    </a>
  )
  const featureName = featureNames.find((name) => active === name + '-learning')
  const topic = learningTopics.find(({ id }) => id === active)
  const navigation = (
    <nav aria-label="开发文档导航">
      {navGroups.map(({ title, entries, icon: Icon }) => (
        <div className={styles.navGroup} key={title}>
          <span>
            <Icon size={15} aria-hidden /> {title}
          </span>
          {entries.map(navLink)}
        </div>
      ))}
      <details open={stagesOpen} onToggle={(event) => setStagesOpen(event.currentTarget.open)}>
        <summary>
          <Layers3 size={15} aria-hidden /> 阶段记录
        </summary>
        <div className={styles.navGroup}>{stages.map(navLink)}</div>
      </details>
    </nav>
  )
  return (
    <div className={`development-docs ${styles.docs}`}>
      <div className={styles.topbar}>
        <Brand caption="开发文档" />
        <div className={styles.topActions}>
          <a href="/learn">全栈学习 →</a>
          <DocSearch entries={searchEntries} navigate={navigate} />
          <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="auto" type="button" className={styles.menuButton}>
                文档导航
              </Button>
            </DialogTrigger>
            <DialogContent className="!left-0 !top-0 !h-dvh !w-[min(85vw,320px)] !max-w-none !translate-x-0 !translate-y-0 content-start overflow-y-auto !rounded-none">
              <DialogTitle>文档导航</DialogTitle>
              <DialogDescription className="sr-only">选择一个开发文档栏目。</DialogDescription>
              <div className={styles.drawerNav}>{navigation}</div>
            </DialogContent>
          </Dialog>
          <a href="/">返回工作台</a>
        </div>
      </div>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>{navigation}</aside>
        <main className={styles.main} ref={main} tabIndex={-1}>
          {featureName ? (
            <FeatureLearning key={featureName} name={featureName} />
          ) : active === 'editor-state' ? (
            <RecordArticle markdown={records.editorLearning} anchorPrefix="editor-state/" />
          ) : active === 'auth-login' ? (
            <AuthLearning />
          ) : active === 'knowledge-learning' ? (
            <KnowledgeLearning />
          ) : isRecord(active) ? (
            <>
              <RecordHeader id={active} />
              <RecordArticle
                key={active}
                anchorPrefix={active + '/'}
                markdown={phaseRecords[active].markdown}
                openApi={
                  active.startsWith('phase')
                    ? `/openapi/phase-0${active.slice(-1)}.json`
                    : undefined
                }
              />
            </>
          ) : (
            <header className={styles.header}>
              <div>
                <div className={styles.breadcrumb}>
                  {topic ? <a href="#module-learning">模块学习</a> : '开发文档'}
                </div>
                <h1>{sections.find(([id]) => id === active)?.[1]}</h1>
                {topic && <p>{topic.description}</p>}
              </div>
            </header>
          )}
          {active === 'overview' && <OverviewSection select={select} />}
          {active === 'database' && (
            <DatabaseSection
              search={search}
              setSearch={setSearch}
              tablePhase={tablePhase}
              setTablePhase={setTablePhase}
              expanded={expanded}
              setExpanded={setExpanded}
            />
          )}
          {active === 'api' && (
            <ApiSection
              search={search}
              setSearch={setSearch}
              apiPhase={apiPhase}
              setApiPhase={setApiPhase}
              errorCode={
                target.startsWith('api/error-') ? target.slice('api/error-'.length) : undefined
              }
            />
          )}
          {active === 'startup' && <StartupSection />}
          {active === 'architecture' && <ArchitectureSection />}
          {active === 'progress' && <ProgressSection />}
          {active === 'module-learning' && (
            <ul className={styles.learningIndex}>
              {[
                ...learningTopics,
                ...featureNames.map((name) => ({
                  id: name + '-learning',
                  title: features[name].title,
                  description: features[name].summary,
                })),
              ].map(({ id, title, description }) => (
                <li key={id}>
                  <a href={'#' + id}>{title}</a>
                  <p>{description}</p>
                </li>
              ))}
            </ul>
          )}
          {active === 'knowledge-ui-learning' && (
            <>
              <RecordArticle
                anchorPrefix="knowledge-ui-learning/"
                markdown={records.knowledgeUiLearning}
                openApi="/openapi/phase-06.json"
              />
              <RelatedLearning previous={{ href: '#knowledge-learning', title: '知识库' }} />
            </>
          )}
          <footer className={styles.footer}>
            代码与运行结果是最终依据 · 页面不展示本机密码、API Key 或业务数据
          </footer>
        </main>
      </div>
    </div>
  )
}
