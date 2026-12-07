// Local acceptance helper: never log request bodies, tokens, or credentials.
import http from 'node:http'
import readline from 'node:readline'
let disconnected = false
const server = http.createServer((req, res) => {
  if (disconnected && req.method === 'PUT' && /\/workflow\/draft$/.test(req.url ?? '')) {
    req.socket.destroy()
    return
  }
  const upstream = http.request(
    { hostname: '127.0.0.1', port: 4300, path: req.url, method: req.method, headers: req.headers },
    (reply) => {
      res.writeHead(reply.statusCode ?? 502, reply.headers)
      reply.pipe(res)
    },
  )
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502)
    res.end('Acceptance upstream unavailable')
  })
  req.pipe(upstream)
})
const sockets = new Set()
server.on('connection', (socket) => {
  sockets.add(socket)
  socket.on('close', () => sockets.delete(socket))
})
server.on('upgrade', (req, socket, head) => {
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: 4300,
    path: req.url,
    method: req.method,
    headers: req.headers,
  })
  upstream.on('upgrade', (reply, remote, remoteHead) => {
    socket.write(
      `HTTP/1.1 ${reply.statusCode} ${reply.statusMessage}\r\n` +
        Object.entries(reply.headers)
          .map(([key, value]) => `${key}: ${value}`)
          .join('\r\n') +
        '\r\n\r\n',
    )
    if (head.length) remote.write(head)
    if (remoteHead.length) socket.write(remoteHead)
    remote.pipe(socket)
    socket.pipe(remote)
    remote.on('error', () => socket.destroy())
    socket.on('error', () => remote.destroy())
    socket.on('close', () => remote.destroy())
  })
  upstream.on('error', () => socket.destroy())
  upstream.end()
})
server.listen(0, '127.0.0.1', () =>
  console.log(
    `Acceptance proxy: http://127.0.0.1:${server.address().port}; commands: fail, recover, quit`,
  ),
)
const input = readline.createInterface({ input: process.stdin })
input.on('line', (line) => {
  if (line === 'fail') {
    disconnected = true
    console.log('Draft transport disconnected')
  } else if (line === 'recover') {
    disconnected = false
    console.log('Draft transport restored')
  } else if (line === 'quit') {
    for (const socket of sockets) socket.destroy()
    server.closeAllConnections()
    server.close()
    input.close()
  }
})
input.on('close', () => {
  for (const socket of sockets) socket.destroy()
  server.closeAllConnections()
  server.close()
})
