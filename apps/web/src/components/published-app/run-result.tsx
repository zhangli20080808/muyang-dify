import { Button } from '../ui/button'
import { Card, CardContent } from '../ui/card'
import { labels, type usePublishedApp } from './use-published-app'

export function RunResult({ execution }: { execution: ReturnType<typeof usePublishedApp> }) {
  const { selected, refreshRun } = execution
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <h2>运行结果</h2>
        {selected ? (
          <>
            <p role="status">{labels[selected.status] ?? selected.status}</p>
            <code className="break-all text-xs">{selected.id}</code>
            {selected.output && (
              <pre className="whitespace-pre-wrap break-words rounded-lg bg-muted p-4 text-sm">
                {Object.entries(selected.output)
                  .map(
                    ([name, value]) =>
                      `${name}\n${typeof value === 'string' ? value : JSON.stringify(value)}`,
                  )
                  .join('\n\n')}
              </pre>
            )}
            {selected.errorCode && (
              <p role="alert" className="error">
                {selected.errorCode === 'MODEL_QUOTA_EXCEEDED'
                  ? '模型服务额度不足，请联系空间管理员。'
                  : selected.errorCode}
              </p>
            )}
            <Button variant="outline" onClick={() => void refreshRun()}>
              刷新运行状态
            </Button>
          </>
        ) : (
          <p>提交后可在这里查看结果。</p>
        )}
      </CardContent>
    </Card>
  )
}
