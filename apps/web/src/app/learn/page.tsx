'use client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  ChevronRight,
  NotebookPen,
  Search,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Brand } from '../../components/brand'
import { goToLogin, isUnauthorized, request } from '../../lib/api'
import snippets from '../../generated/snippets.json'
import { topics, chapters } from './course'
import { Notes } from './notes'
import s from './study.module.css'
const stateNames = { new: '未开始', learning: '学习中', review: '待复习', mastered: '已掌握' }
type Progress = { chapter: string; status: keyof typeof stateNames }
type Entry = { id: string; chapter: string; title: string; content: string }
export default function LearnPage() {
  const [page, setPage] = useState('overview'),
    [query, setQuery] = useState('')
  const [progress, setProgress] = useState<Progress[]>([]),
    [notes, setNotes] = useState<Entry[]>([])
  const [auth, setAuth] = useState<'checking' | 'guest' | 'member' | 'error'>('checking')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [searching, setSearching] = useState(false)
  useEffect(() => {
    function navigate() {
      setPage(location.hash.slice(1) || 'overview')
      setQuery('')
      setError('')
      window.scrollTo(0, 0)
    }
    navigate()
    window.addEventListener('hashchange', navigate)
    request<Progress[]>('/learning/progress')
      .then((rows) => {
        setProgress(rows)
        setAuth('member')
      })
      .catch((e) => setAuth(isUnauthorized(e) ? 'guest' : 'error'))
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  const notebook = page === 'notes',
    review = page === 'review',
    member = auth === 'member'
  useEffect(() => {
    if (!notebook || !member) return
    let active = true
    setSearching(true)
    setNotes([])
    setError('')
    const timer = setTimeout(
      () =>
        request<Entry[]>('/learning/notes?search=' + encodeURIComponent(query))
          .then((rows) => {
            if (active) setNotes(rows)
          })
          .catch(() => {
            if (active) setError('笔记读取失败，请刷新重试')
          })
          .finally(() => {
            if (active) setSearching(false)
          }),
      220,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, notebook, member])
  const status = (id: string) => progress.find((p) => p.chapter === id)?.status ?? 'new'
  const index = chapters.findIndex((c) => c.id === page),
    current = chapters[index],
    topic = topics.find((t) => page === 'topic-' + t.key)
  const done = chapters.filter((c) => status(c.id) === 'mastered').length
  const resume =
    chapters.find((c) => c.id === progress.find((p) => p.status === 'learning')?.chapter) ??
    chapters.find((c) => status(c.id) !== 'mastered') ??
    chapters[0]
  const filtered = chapters.filter(
    (c) =>
      (!topic || c.key === topic.key) &&
      (!review || status(c.id) === 'review') &&
      [c.name, c.topic, c.concept, c.task]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  async function mark(next: Progress['status']) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const row = await request<Progress>('/learning/progress/' + page, {
        method: 'PUT',
        body: JSON.stringify({ status: next }),
      })
      setProgress((old) => [row, ...old.filter((p) => p.chapter !== page)])
      toast.success('进度已保存 · ' + stateNames[next])
    } catch (e) {
      if (isUnauthorized(e)) setAuth('guest')
      setError('进度保存失败，请检查登录状态和网络')
      toast.error('进度未保存')
    } finally {
      setBusy(false)
    }
  }
  const snippet = current && snippets[current.source]
  const login =
    auth === 'guest' ? (
      <Button
        variant="ghost"
        size="auto"
        className={s.cta}
        onClick={() => goToLogin('/learn#' + page)}
      >
        登录后同步笔记与进度
      </Button>
    ) : auth === 'error' ? (
      <p role="alert">进度加载失败，请刷新重试。</p>
    ) : null
  return (
    <div className={s.shell}>
      <aside>
        <Brand caption="全栈学习" />
        <nav>
          <a aria-current={page === 'overview'} href="#overview">
            <BookOpen />
            学习总览
          </a>
          <a aria-current={review} href="#review">
            <Bookmark />
            待复习 <small>{progress.filter((p) => p.status === 'review').length}</small>
          </a>
          <a aria-current={notebook} href="#notes">
            <NotebookPen />
            我的笔记
          </a>
          <strong>技术专题</strong>
          {topics.map((t, i) => (
            <a
              key={t.key}
              aria-current={(topic?.key ?? current?.key) === t.key}
              href={'#topic-' + t.key}
            >
              <span>{String(i + 1).padStart(2, '0')}</span>
              {t.title}
              <small>
                {t.items.filter((c) => status(c.id) === 'mastered').length}/{t.items.length}
              </small>
            </a>
          ))}
        </nav>
      </aside>
      <main>
        <header>
          <a href="/">← 应用工作台</a>
          <a href="/development">开发记录 ↗</a>
        </header>
        {current ? (
          <article key={page}>
            <a className={s.link} href={'#topic-' + current.key}>
              {current.topic} / 第 {Number(page.slice(-2))} 节
            </a>
            <h1>{current.name}</h1>
            <p>{current.concept}</p>
            {current.example && <p>{current.example}</p>}
            <h2>读项目源码</h2>
            <div className={s.code}>
              <div>
                {snippet.file} · L{snippet.line}
              </div>
              <pre>
                <code>{snippet.code}</code>
              </pre>
            </div>
            <a className={s.link} href={'/development#' + current.doc}>
              查看相关开发记录 ↗
            </a>
            <section className={s.task}>
              <h2>动手验证</h2>
              <p>{current.task}</p>
              <b>验收与复盘</b>
              <p>{current.check}</p>
            </section>
            {member && (
              <div className={s.controls}>
                {Object.entries(stateNames).map(([key, label]) => (
                  <Button
                    variant="ghost"
                    size="auto"
                    key={key}
                    aria-pressed={status(page) === key}
                    disabled={busy}
                    onClick={() => mark(key as Progress['status'])}
                  >
                    {label}
                  </Button>
                ))}
                {busy && '保存中…'}
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {login}
            {member && <Notes chapter={page} />}
            <header>
              <a href={'#' + (chapters[index - 1]?.id ?? 'overview')}>
                ← {chapters[index - 1]?.name ?? '总览'}
              </a>
              <a href={'#' + (chapters[index + 1]?.id ?? 'overview')}>
                {chapters[index + 1]?.name ?? '总览'} →
              </a>
            </header>
          </article>
        ) : (
          <>
            <h1>{notebook ? '我的笔记' : review ? '待复习' : (topic?.title ?? 'AI 全栈学习')}</h1>
            <p>
              {notebook
                ? '搜索最近 100 条匹配的笔记，点击返回所属章节。'
                : review
                  ? '重新验证标记过的问题，通过后改为已掌握。'
                  : (topic?.desc ??
                    topics.length +
                      ' 个专题 · ' +
                      chapters.length +
                      ' 节练习，从登录请求到知识库应用上线。')}
            </p>
            {!notebook && !review && !topic && (
              <section className={s.resume}>
                <div>
                  <small>
                    {done === chapters.length ? '全部掌握 · 回顾' : '建议下一节'} / {resume.topic}
                  </small>
                  <h2>{resume.name}</h2>
                  <a className={s.cta} href={'#' + resume.id}>
                    {progress.length ? '继续学习' : '开始学习'}
                    <ArrowRight size={16} />
                  </a>
                </div>
                <div
                  className={s.ring}
                  style={{
                    background:
                      'conic-gradient(var(--primary) ' +
                      (done / chapters.length) * 360 +
                      'deg,var(--border) 0)',
                  }}
                >
                  <div>
                    {done} / {chapters.length}
                    <small>已掌握</small>
                  </div>
                </div>
              </section>
            )}
            {login}
            {error && <p role="alert">{error}</p>}
            <label className={s.search}>
              <Search size={17} />
              <Input
                type="search"
                className="h-auto min-w-0 border-0 p-0 shadow-none focus-visible:ring-0"
                maxLength={160}
                placeholder={notebook ? '搜索标题或正文' : '查找章节、知识点或任务'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {notebook ? (
              member &&
              (searching ? (
                <p>搜索中…</p>
              ) : notes.length ? (
                notes.map((n) => (
                  <a className={s.entry} key={n.id} href={'#' + n.chapter}>
                    <small>{chapters.find((c) => c.id === n.chapter)?.name}</small>
                    <b>{n.title}</b>
                    <p>{n.content.slice(0, 150)}</p>
                  </a>
                ))
              ) : (
                !error && <p>没有匹配的笔记，可在章节底部记录练习结果。</p>
              ))
            ) : (
              <>
                {!filtered.length && (
                  <p>
                    {review && !query
                      ? '还没有待复习的章节。遇到难点时，在章节内点“待复习”。'
                      : '没有匹配的章节'}
                  </p>
                )}
                {topics.map((t, i) => {
                  const list = filtered.filter((c) => c.key === t.key)
                  return list.length ? (
                    <section key={t.key} className={s.group}>
                      {!topic && (
                        <a href={'#topic-' + t.key}>
                          <h2>
                            {i + 1}. {t.title}
                          </h2>
                          <p>{t.desc}</p>
                        </a>
                      )}
                      {list.map((c) => (
                        <a className={s.row} key={c.id} href={'#' + c.id}>
                          <span>{c.id.slice(-2)}</span>
                          <b>{c.name}</b>
                          <small>
                            {status(c.id) === 'mastered' && <CheckCircle2 size={14} />}
                            {stateNames[status(c.id)]}
                          </small>
                          <ChevronRight size={15} />
                        </a>
                      ))}
                    </section>
                  ) : null
                })}
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
