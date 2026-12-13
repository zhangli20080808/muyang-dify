const base = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '')
const model = process.argv[2] || 'embeddinggemma'
try {
  const response = await fetch(base + '/api/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, stream: true }),
  })
  if (!response.ok || !response.body) throw Error('下载请求失败，HTTP ' + response.status)
  let buffer = '',
    last = -10
  for await (const part of response.body) {
    buffer += new TextDecoder().decode(part)
    let end
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end)
      buffer = buffer.slice(end + 1)
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.error) throw Error('模型下载失败，请检查 Ollama 日志和网络')
      if (event.total) {
        const percent = Math.floor((100 * (event.completed || 0)) / event.total)
        if (percent >= last + 5) {
          console.log('模型下载：' + percent + '%')
          last = percent
        }
      } else console.log(event.status)
    }
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
