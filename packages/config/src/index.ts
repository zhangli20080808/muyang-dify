import { z } from 'zod'
export function config() {
  return z
    .object({
      DATABASE_URL: z.string().url(),
      API_PORT: z.coerce.number().int().min(1024).max(65535).default(4301),
      APP_ORIGIN: z.string().url(),
      SESSION_SECRET: z.string().min(32),
      QDRANT_URL: z.string().url(),
      QDRANT_API_KEY: z.string().min(16),
    })
    .parse(process.env)
}
