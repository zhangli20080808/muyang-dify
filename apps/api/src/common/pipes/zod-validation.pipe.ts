import type { PipeTransform } from '@nestjs/common'
import type { ZodType } from 'zod'
import { fail } from '../http/api-error'
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(
    private readonly schema: ZodType<T>,
    private readonly message: string,
  ) {}
  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value)
    if (!parsed.success) fail(400, 'INVALID_INPUT', this.message)
    return parsed.data
  }
}
