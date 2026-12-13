import type { Definition } from '@zhiliu/workflow-schema'
export class History {
  past: Definition[] = []
  future: Definition[] = []
  push(value: Definition) {
    this.past.push(structuredClone(value))
    this.past = this.past.slice(-50)
    this.future = []
  }
  undo(value: Definition) {
    const previous = this.past.pop()
    if (previous) this.future.push(structuredClone(value))
    return previous
  }
  redo(value: Definition) {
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
