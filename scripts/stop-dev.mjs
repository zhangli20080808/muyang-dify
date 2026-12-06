import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { realpathSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const delay = (ms) => new Promise((done) => setTimeout(done, ms))
async function output(command, args, allowEmpty = false) {
  try {
    return (await exec(command, args, { maxBuffer: 4 * 1024 * 1024 })).stdout
  } catch (error) {
    if (allowEmpty && error.code === 1 && !error.stderr?.trim()) return ''
    throw new Error(`无法执行 ${command}；请确认已安装该命令。`, { cause: error })
  }
}
async function cwdOf(pid) {
  const result = await output('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], true)
  const cwd = result
    .split('\n')
    .find((line) => line.startsWith('n'))
    ?.slice(1)
  try {
    return cwd ? realpathSync(cwd) : undefined
  } catch {
    return undefined
  }
}
function running(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (error.code === 'ESRCH') return false
    throw error
  }
}
function signal(pid, name) {
  try {
    process.kill(pid, name)
  } catch (error) {
    if (error.code !== 'ESRCH') throw error
  }
}
async function listeners(ports) {
  return (
    await output(
      'lsof',
      ['-nP', ...ports.map((port) => `-iTCP:${port}`), '-sTCP:LISTEN', '-t'],
      true,
    )
  )
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(Number)
}

export async function stopDev({
  root = projectRoot,
  ports = [4300, Number(process.env.API_PORT ?? 4301)],
} = {}) {
  if (process.platform === 'win32')
    throw new Error('当前开发服务清理脚本支持 macOS/Linux，需要 ps 和 lsof。')
  if (!ports.length || ports.some((port) => !Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new Error('开发端口配置无效，请检查 API_PORT。')
  }
  root = realpathSync(root)
  const belongs = (cwd) => cwd === root || cwd?.startsWith(root + sep)
  const rows = (await output('ps', ['-axo', 'pid=,ppid=,command='])).split('\n').flatMap((line) => {
    const match = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line)
    return match ? [{ pid: Number(match[1]), parent: Number(match[2]), command: match[3] }] : []
  })
  // Never stop this invocation, its shell, terminal, or any other ancestor.
  const ancestors = new Set()
  for (
    let pid = process.pid;
    pid && !ancestors.has(pid);
    pid = rows.find((row) => row.pid === pid)?.parent
  )
    ancestors.add(pid)
  const isDev =
    /next-server|next(?:\/dist\/bin\/next)?\s+(?:dev|start)\b|tsx\S*\s+watch\b|turbo\S*\s+(?:run\s+dev|--skip-infer\s+daemon)|pnpm(?:\.cjs)?\s+(?:run\s+)?dev\s*$|dotenv\S*.*turbo\s+run\s+dev/
  const targets = new Set()
  for (const row of rows) {
    if (!ancestors.has(row.pid) && isDev.test(row.command) && belongs(await cwdOf(row.pid)))
      targets.add(row.pid)
  }
  // Also support manually started or built services on the configured ports.
  for (const pid of await listeners(ports)) {
    if (!ancestors.has(pid) && belongs(await cwdOf(pid))) targets.add(pid)
  }
  // Include watcher children and the Worker, even when they do not listen on a port.
  let changed
  do {
    changed = false
    for (const row of rows) {
      if (targets.has(row.parent) && !targets.has(row.pid) && !ancestors.has(row.pid)) {
        targets.add(row.pid)
        changed = true
      }
    }
  } while (changed)
  for (const pid of targets) signal(pid, 'SIGTERM')
  const deadline = Date.now() + 5000
  while ([...targets].some(running) && Date.now() < deadline) await delay(100)
  for (const pid of targets) {
    // Recheck ownership before forcing a process that did not exit gracefully.
    if (running(pid) && belongs(await cwdOf(pid))) signal(pid, 'SIGKILL')
  }
  let occupied = await listeners(ports)
  const releaseDeadline = Date.now() + 2000
  while (occupied.length && Date.now() < releaseDeadline) {
    await delay(100)
    occupied = await listeners(ports)
  }
  if (occupied.length)
    throw new Error(
      `端口 ${ports.join('/')} 仍被进程 ${[...new Set(occupied)].join(', ')} 占用，已中止启动；请检查占用进程。`,
    )
  console.log(`开发服务已清理，端口 ${ports.join('/')} 已释放。`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  stopDev().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
