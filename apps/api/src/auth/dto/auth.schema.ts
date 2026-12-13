import { z } from 'zod'
export const loginSchema = z
  .object({
    email: z.string().trim().email().max(254).describe('邮箱地址，最多 254 字符，首尾空白自动去除'),
    password: z.string().min(1).max(256).describe('登录密码，1–256 字符'),
  })
  .strict()
export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(40).describe('用户昵称，2–40 字符，首尾空白自动去除'),
    email: z.string().trim().email().max(254).describe('邮箱地址，最多 254 字符，首尾空白自动去除'),
    password: z.string().min(12).max(128).describe('注册密码，12–128 字符'),
  })
  .strict()
export type LoginDto = z.infer<typeof loginSchema>
export type RegisterDto = z.infer<typeof registerSchema>
