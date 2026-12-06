import { WorkerHeartbeat, MoreThanOrEqual } from '@zhiliu/database'
import { Inject, Injectable } from '@nestjs/common'
import {
  DATABASE,
  API_CONFIG,
  type Database,
  type ApiConfig,
} from '../infrastructure/infrastructure.module'
@Injectable()
export class HealthService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(API_CONFIG) private readonly env: ApiConfig,
  ) {}
  async ready() {
    const results = await Promise.allSettled([
      this.db.query('SELECT 1'),
      fetch(`${this.env.QDRANT_URL}/collections`, {
        headers: { 'api-key': this.env.QDRANT_API_KEY },
        signal: AbortSignal.timeout(3000),
      }).then((r) => {
        if (!r.ok) throw new Error('Qdrant unavailable')
      }),
      this.db
        .getRepository(WorkerHeartbeat)
        .count({ where: { updatedAt: MoreThanOrEqual(new Date(Date.now() - 20000)) } })
        .then((n) => {
          if (!n) throw new Error('Worker unavailable')
        }),
    ])
    const services = {
      postgres: results[0].status === 'fulfilled',
      qdrant: results[1].status === 'fulfilled',
      worker: results[2].status === 'fulfilled',
    }
    const ready = Object.values(services).every(Boolean)
    return { status: ready ? ('ready' as const) : ('degraded' as const), services }
  }
}
