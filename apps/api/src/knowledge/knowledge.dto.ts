import { z } from 'zod'
export const createKnowledgeSchema = z
  .object({
    name: z.string().trim().min(1).max(60).describe('知识库名称，1-60 字符'),
    provider: z
      .enum(['openai', 'ollama'])
      .default('openai')
      .describe('嵌入来源，openai 使用模型连接，ollama 使用服务端本地地址'),
    connectionId: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe('嵌入连接，openai 必填当前空间连接 ID；ollama 留空'),
    model: z.string().trim().min(1).max(100).describe('嵌入模型，服务商支持的向量模型标识'),
    dimensions: z.number().int().min(1).max(8192).describe('向量维度，必须与模型实际输出一致'),
  })
  .strict()
  .refine(
    (v) => (v.provider === 'ollama' ? !v.connectionId : !!v.connectionId),
    '嵌入来源与连接不匹配',
  )
export const searchKnowledgeSchema = z
  .object({
    query: z.string().trim().min(1).max(2000).describe('检索问题，1-2000 字符'),
    topK: z.number().int().min(1).max(10).default(5).describe('召回数量，1-10 条，默认 5 条'),
  })
  .strict()
export const chunkPageSchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .default(20)
      .describe('每页切片数，默认 20，最多 50'),
    cursor: z
      .string()
      .regex(/^[a-f0-9-]{36}:[0-9]{1,3}$/)
      .optional()
      .describe('上一页返回的 nextCursor'),
  })
  .strict()
export default { createKnowledgeSchema, searchKnowledgeSchema, chunkPageSchema }
