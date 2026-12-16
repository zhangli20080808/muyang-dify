'use client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Disclosure } from '@/components/ui/disclosure'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { request } from '../../lib/api'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '../../components/ui/alert-dialog'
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
  // 待确认删除的笔记：null 表示弹窗关闭
  const [pendingDelete, setPendingDelete] = useState<Note | null>(null)
  const [deleting, setDeleting] = useState(false)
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
    if (deleting) return
    setDeleting(true)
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
      setDeleting(false)
      // 成功与失败都关掉弹窗：失败时的错误提示在页面上，被遮罩挡住用户看不见
      setPendingDelete(null)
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
                <Disclosure className="min-w-0 flex-1" title={note.title}>
                  <p className="mt-2 pl-6 text-sm leading-6 whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                    {note.content}
                  </p>
                </Disclosure>
                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setId(note.id)
                      setTitle(note.title)
                      setContent(note.content)
                    }}
                  >
                    编辑
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    type="button"
                    disabled={busy}
                    onClick={() => setPendingDelete(note)}
                  >
                    删除
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={save}>
            <label htmlFor="note-title">笔记名称</label>
            <Input
              id="note-title"
              value={title}
              maxLength={120}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="为笔记起个名字"
            />
            <label htmlFor="note-content">笔记内容</label>
            <Textarea
              id="note-content"
              value={content}
              maxLength={50000}
              rows={6}
              onChange={(e) => setContent(e.target.value)}
              placeholder="写下你的理解、问题或实践结果…"
            />
            <Button className="mt-3 mr-2" type="submit" disabled={busy}>
              {busy ? '处理中…' : id ? '保存修改' : '保存笔记'}
            </Button>
            {id && (
              <Button
                variant="ghost"
                size="sm"
                type="button"
                disabled={busy}
                onClick={() => {
                  setId(null)
                  setTitle('')
                  setContent('')
                }}
              >
                取消编辑
              </Button>
            )}
          </form>
        </>
      )}
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          // 删除请求进行中不允许 Esc / 点遮罩关闭，否则会出现
          // 弹窗关了但请求还在跑的错觉
          if (!open && !deleting) setPendingDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条笔记？</AlertDialogTitle>
            <AlertDialogDescription>
              「{pendingDelete?.title}」及其内容将被永久删除，无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                // 拦住 Radix 的自动关闭，等请求有结果再关
                e.preventDefault()
                if (pendingDelete) void remove(pendingDelete)
              }}
            >
              {deleting ? '删除中…' : '删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
