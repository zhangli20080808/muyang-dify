import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { spawn } from 'node:child_process'
const appBinary = '/Applications/Ollama.app/Contents/Resources/ollama'
const installed = (process.env.PATH || '')
  .split(delimiter)
  .map((directory) => join(directory, process.platform === 'win32' ? 'ollama.exe' : 'ollama'))
  .find((path) => existsSync(path))
const binary = process.env.OLLAMA_BIN || (existsSync(appBinary) ? appBinary : installed) || 'ollama'
const host = process.env.OLLAMA_HOST || '127.0.0.1:11434'
try {
  const response = await fetch(
    new URL('/api/version', host.includes('://') ? host : 'http://' + host),
    {
      signal: AbortSignal.timeout(1500),
    },
  )
  if (response.ok && typeof (await response.json()).version === 'string') {
    console.log('Ollama 服务已运行，无需重复启动。')
    process.exit(0)
  }
} catch {}
console.log('正在启动 Ollama：' + binary)
const child = spawn(binary, ['serve'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    OLLAMA_NUM_PARALLEL: '1',
    OLLAMA_MAX_LOADED_MODELS: '1',
    OLLAMA_HOST: host,
  },
})
child.on('error', () => {
  console.error('未找到 Ollama，请先安装或设置 OLLAMA_BIN。也可用 pnpm embedding:up 启动容器。')
  process.exitCode = 1
})
child.on('exit', (code) => {
  process.exitCode = code ?? 1
})
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
