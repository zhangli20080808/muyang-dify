const line = '─'.repeat(64)

export function section(title: string) {
  console.log(`\n${line}\n${title}\n${line}`)
}

export function step(title: string) {
  console.log(`\n▸ ${title}`)
}

export function log(label: string, value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  console.log(`   ${label.padEnd(34, '·')} ${text}`)
}

export function expect(label: string, actual: unknown, wanted: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(wanted)
  console.log(
    `   ${ok ? '✓' : '✗'} ${label}${ok ? '' : `（实际 ${JSON.stringify(actual)}，期望 ${JSON.stringify(wanted)}）`}`,
  )
  if (!ok) process.exitCode = 1
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
