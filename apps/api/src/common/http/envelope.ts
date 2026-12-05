import type { Request } from 'express'
export function envelope(req: Request, data: unknown) {
  return { data, requestId: (req as Request & { requestId: string }).requestId }
}
