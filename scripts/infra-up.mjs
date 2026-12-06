import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const exec = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export async function startInfra({
  executable = 'docker',
  checkTimeoutMs = 10000,
  startTimeoutMs = 180000,
} = {}) {
  console.log('检查 Docker 引擎连接…')
  try {
    await exec(executable, ['info', '--format', '{{.ServerVersion}}'], {
      cwd: root,
      timeout: checkTimeoutMs,
      killSignal: 'SIGKILL',
    })
  } catch (error) {
    throw new Error(
      error.code === 'ENOENT'
        ? '找不到 Docker 命令，请先安装并启动 Docker Desktop。'
        : 'Docker 引擎未响应或不可用，已中止启动。请检查 Docker Desktop 状态；若 docker info 同样卡住，请重启 Docker Desktop 后重新运行 pnpm dev。重启会中断其他项目容器。',
      { cause: error },
    )
  }
  console.log('Docker 引擎已连接，正在启动或复用 PostgreSQL / Qdrant…')
  await new Promise((done, reject) => {
    const detached = process.platform !== 'win32'
    const child = spawn(
      executable,
      ['compose', '--env-file', '.env', '-f', 'infra/compose.dev.yml', 'up', '-d'],
      { cwd: root, stdio: 'inherit', detached },
    )
    let timedOut = false
    let cancelled = false
    const cancel = () => {
      cancelled = true
      try {
        if (detached) process.kill(-child.pid, 'SIGKILL')
        else child.kill('SIGKILL')
      } catch (error) {
        if (error.code !== 'ESRCH') reject(error)
      }
    }
    process.once('SIGINT', cancel)
    process.once('SIGTERM', cancel)
    const heartbeat = setInterval(
      () => console.log('仍在等待 Docker Compose；首次启动可能正在拉取镜像…'),
      10000,
    )
    const timeout = setTimeout(() => {
      timedOut = true
      try {
        if (detached) process.kill(-child.pid, 'SIGKILL')
        else child.kill('SIGKILL')
      } catch (error) {
        if (error.code !== 'ESRCH') reject(error)
      }
    }, startTimeoutMs)
    const cleanup = () => {
      clearInterval(heartbeat)
      clearTimeout(timeout)
      process.removeListener('SIGINT', cancel)
      process.removeListener('SIGTERM', cancel)
    }
    child.once('error', (error) => {
      cleanup()
      reject(error)
    })
    child.once('close', (code) => {
      cleanup()
      if (cancelled) reject(new Error('已取消 Docker Compose 启动命令。'))
      else if (timedOut)
        reject(
          new Error(
            'Docker Compose 启动超时，已停止等待；容器可能部分启动。请检查 Docker Desktop、镜像下载网络和容器状态，再运行 pnpm infra:up。',
          ),
        )
      else if (code !== 0)
        reject(new Error(`Docker Compose 启动失败（退出码 ${code}），请检查上方输出。`))
      else {
        console.log('数据库依赖启动命令已完成。')
        done()
      }
    })
  })
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startInfra().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
