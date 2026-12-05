import type { Request, Response, NextFunction } from 'express'
import { randomUUID } from 'node:crypto'
export function requestContext(req: Request, res: Response, next: NextFunction) {
  ;(req as Request & { requestId: string }).requestId = randomUUID()
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  next()
}
