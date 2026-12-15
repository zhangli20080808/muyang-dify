'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { request } from '../../lib/api'
import styles from './study.module.css'
type Note = { id: string; title: string; content: string }
export function Notes({ chapter }: { chapter: string }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [id, setId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const base = `/learning/chapters/${chapter}/notes`
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setNotes([])
    setId(null)
    setTitle('')
    setContent('')
    request<Note[]>(base)
      .then((items) => {
        if (active) setNotes(items)
      })
      .catch(() => {
        if (active) setError('无法加载笔记，请确认已登录并重试。')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [base])
  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await request<Note>(base + (id ? `/${id}` : ''), {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({ title, content }),
      })
      setNotes((items) => [result, ...items.filter((item) => item.id !== result.id)])
      setId(null)
      setTitle('')
      setContent('')
      toast.success('笔记已保存')
    } catch {
      setError('保存失败，请检查登录状态和笔记内容后重试。')
      toast.error('笔记保存失败')
    } finally {
      setBusy(false)
    }
  }
  async function remove(note: Note) {
    if (busy || !window.confirm(`确定删除笔记「${note.title}」？`)) return
    setBusy(true)
    setError('')
    try {
      await request(`${base}/${note.id}`, { method: 'DELETE' })
      setNotes((items) => items.filter((item) => item.id !== note.id))
      if (id === note.id) {
        setId(null)
        setTitle('')
        setContent('')
      }
      toast.success('笔记已删除')
    } catch {
      setError('删除失败，请重试。')
      toast.error('笔记删除失败')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={styles.notes}>
      <a className={styles.eyebrow} href="#notes">
        查看全部笔记 →
      </a>
      <h3>章节笔记</h3>
      <p>记录自己的理解，笔记仅对当前账号可见。</p>
      {error && (
        <p role="alert" className={styles.note}>
          {error} <a href="/">前往登录</a>
        </p>
      )}
      {loading ? (
        <p>正在加载笔记…</p>
      ) : (
        <>
          <div className={styles.noteList}>
            {notes.map((note) => (
              <div key={note.id}>
                <details className="min-w-0 flex-1">
                  <summary className="cursor-pointer font-semibold">{note.title}</summary>
                  <p className="whitespace-pre-wrap">{note.content}</p>
                </details>
                <div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setId(note.id)
                      setTitle(note.title)
                      setContent(note.content)
                    }}
                  >
                    编辑
                  </button>
                  <button type="button" disabled={busy} onClick={() => remove(note)}>
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={save}>
            <label htmlFor="note-title">笔记名称</label>
            <input
              id="note-title"
              value={title}
              maxLength={120}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="为笔记起个名字"
            />
            <label htmlFor="note-content">笔记内容</label>
            <textarea
              id="note-content"
              value={content}
              maxLength={50000}
              rows={6}
              onChange={(e) => setContent(e.target.value)}
              placeholder="写下你的理解、问题或实践结果…"
            />
            <button type="submit" disabled={busy}>
              {busy ? '处理中…' : id ? '保存修改' : '保存笔记'}
            </button>
            {id && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setId(null)
                  setTitle('')
                  setContent('')
                }}
              >
                取消编辑
              </button>
            )}
          </form>
        </>
      )}
    </section>
  )
}
