export function KnowledgeLoading({ error }: { error: string }) {
  return (
    <main className="loading">
      <h1>正在打开知识库…</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <a href="/">返回工作台 / 登录</a>
    </main>
  )
}
