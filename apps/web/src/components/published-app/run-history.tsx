import { Button } from '../ui/button'
import { labels, type usePublishedApp } from './use-published-app'

export function RunHistory({ execution }: { execution: ReturnType<typeof usePublishedApp> }) {
  const { history, setSelected, setError } = execution
  return (
    <>
      <h2>我的最近运行</h2>
      {!history.length && <p>暂无使用记录。</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {history.map((r) => (
          <Button
            key={r.id}
            variant="outline"
            className="h-auto justify-start whitespace-normal p-4 text-left"
            onClick={() => {
              setSelected(r)
              setError('')
            }}
          >
            {new Date(r.createdAt).toLocaleString()} · {labels[r.status] ?? r.status} ·{' '}
            {r.id.slice(0, 8)}
          </Button>
        ))}
      </div>
    </>
  )
}
