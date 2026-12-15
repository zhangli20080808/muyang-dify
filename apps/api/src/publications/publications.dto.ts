import { z } from 'zod'
const id = z.string().min(1).max(100)
export const publishSchema = z
  .object({ revision: z.number().int().positive().describe('已保存草稿修订号，发布前必须匹配') })
  .strict()
export const publishedRunSchema = z
  .object({
    conversationId: z
      .string()
      .uuid()
      .optional()
      .describe('同一发布版本的会话编号，首次由客户端生成'),
    releaseId: id.describe('当前发布版本标识，变更后返回 412'),
    inputs: z
      .record(z.union([z.string().max(20000), z.number().finite(), z.boolean()]))
      .describe('开始节点输入字段值'),
  })
  .strict()
export const invokeSchema = publishedRunSchema.omit({ releaseId: true, conversationId: true })
export const createKeySchema = z
  .object({
    name: z.string().trim().min(1).max(60).describe('密钥名称'),
    releaseId: id.describe('此密钥固定绑定的发布版本'),
    expiresInDays: z
      .number()
      .int()
      .min(1)
      .max(365)
      .default(90)
      .describe('有效天数，默认 90，最多 365'),
    rateLimitPerMinute: z
      .number()
      .int()
      .min(1)
      .max(60)
      .default(20)
      .describe('每分钟最多创建运行数，默认 20'),
  })
  .strict()
