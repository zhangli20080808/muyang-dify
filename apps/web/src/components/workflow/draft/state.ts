import type { Definition } from '@zhiliu/workflow-schema'
export class History {
  past: Definition[] = []
  future: Definition[] = []
  private lastKey?: string
  private lastAt = 0
  endGroup() {
    this.lastKey = undefined
  }
  push(value: Definition, mergeKey?: string, now = Date.now(), continuous = false) {
    // 合并时保留第一笔修改之前的快照，撤销一次即可回到输入前。
    const merge = mergeKey && this.lastKey === mergeKey && (continuous || now - this.lastAt < 600)
    this.lastKey = mergeKey
    this.lastAt = now
    if (merge) return
    this.past.push(structuredClone(value))
    this.past = this.past.slice(-50)
    this.future = []
  }
  undo(value: Definition) {
    this.endGroup()
    const previous = this.past.pop()
    if (previous) this.future.push(structuredClone(value))
    return previous
  }
  redo(value: Definition) {
    this.endGroup()
    const next = this.future.pop()
    if (next) this.past.push(structuredClone(value))
    return next
  }
}
export class SaveQueue<T> {
  latest: T | undefined
  running = false
  paused = false
  constructor(
    private save: (value: T) => Promise<void>,
    private failure: (error: unknown) => void,
  ) {}
  enqueue(value: T) {
    this.latest = value
    void this.flush()
  }
  async flush() {
    if (this.running || this.paused || this.latest === undefined) return
    this.running = true
    try {
      while (this.latest !== undefined && !this.paused) {
        const snapshot: T = this.latest
        this.latest = undefined
        try {
          await this.save(snapshot)
        } catch (e) {
          this.latest = this.latest ?? snapshot
          this.paused = true
          this.failure(e)
        }
      }
    } finally {
      this.running = false
    }
  }
  retry() {
    this.paused = false
    void this.flush()
  }
}
