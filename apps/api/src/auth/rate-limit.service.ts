import { Injectable, type OnModuleDestroy } from '@nestjs/common'
import { fail } from '../common/http/api-error'
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly attempts = new Map<string, { count: number; until: number }>()
  private readonly cleanup = setInterval(() => {
    for (const [key, record] of this.attempts)
      if (record.until < Date.now()) this.attempts.delete(key)
  }, 60000).unref()
  check(ip: string | undefined, action: string, maximum: number) {
    const key = `${action}:${ip ?? 'unknown'}`
    const now = Date.now()
    const previous = this.attempts.get(key)
    const record = previous && previous.until > now ? previous : { count: 0, until: now + 60000 }
    if (record.count >= maximum) fail(429, 'RATE_LIMITED', '尝试次数过多，请稍后重试')
    this.attempts.set(key, { count: record.count + 1, until: record.until })
    return key
  }
  reset(key: string) {
    this.attempts.delete(key)
  }
  onModuleDestroy() {
    clearInterval(this.cleanup)
  }
}
