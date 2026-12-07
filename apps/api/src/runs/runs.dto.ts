import { z } from 'zod'
export const runInputSchema = z
  .object({
    revision: z.number().int().positive(),
    inputs: z.record(z.union([z.string().max(20000), z.number().finite(), z.boolean()])),
  })
  .strict()
export const eventCursorSchema = z
  .object({ after: z.coerce.number().int().min(0).default(0) })
  .strict()
