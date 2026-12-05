import { z } from 'zod'
export const loginSchema = z
  .object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) })
  .strict()
export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(40),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(128),
  })
  .strict()
export type LoginDto = z.infer<typeof loginSchema>
export type RegisterDto = z.infer<typeof registerSchema>
