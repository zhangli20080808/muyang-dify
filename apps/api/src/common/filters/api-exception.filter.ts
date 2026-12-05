import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common'
import type { Request, Response } from 'express'
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp(),
      req = ctx.getRequest<Request>(),
      res = ctx.getResponse<Response>()
    const parseStatus = (error as { status?: number })?.status
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : [400, 413].includes(parseStatus ?? 0)
          ? parseStatus!
          : 500
    const detail = error instanceof HttpException ? error.getResponse() : null
    const body =
      typeof detail === 'object' && detail ? (detail as { code?: string; message?: string }) : {}
    res.status(status).json({
      error: {
        code:
          body.code ??
          (status === 404
            ? 'NOT_FOUND'
            : status === 400
              ? 'INVALID_JSON'
              : status === 413
                ? 'PAYLOAD_TOO_LARGE'
                : 'INTERNAL_ERROR'),
        message: body.code
          ? body.message
          : status === 404
            ? '资源不存在'
            : status === 400
              ? '请求 JSON 格式无效'
              : status === 413
                ? '请求内容过大'
                : '服务暂时不可用',
      },
      requestId: (req as Request & { requestId: string }).requestId,
    })
    if (status === 500)
      console.error('Request failed', {
        requestId: (req as Request & { requestId: string }).requestId,
      })
  }
}
