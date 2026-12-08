import { z } from 'zod'
export const createConnectionSchema = z
  .object({
    name: z.string().trim().min(1).max(60).describe('连接名称，1–60 字符'),
    baseUrl: z.string().url().max(2048).describe('服务端允许的 HTTPS Base URL'),
    apiKey: z.string().trim().min(1).max(4096).describe('模型密钥，仅写入，加密存储，不返回'),
    models: z
      .array(z.string().trim().min(1).max(200))
      .min(1)
      .max(50)
      .refine((x) => new Set(x).size === x.length)
      .describe('允许的模型标识列表，不自动发现'),
    apiProtocol: z
      .enum(['chat_completions', 'responses'])
      .default('chat_completions')
      .describe('调用协议；旧连接默认 chat_completions'),
    enabled: z.boolean().default(true).describe('启用状态'),
    tokenParameter: z
      .enum(['max_tokens', 'max_completion_tokens'])
      .default('max_tokens')
      .describe('供应商支持的输出 Token 参数'),
    disableThinking: z
      .boolean()
      .default(true)
      .describe('是否发送禁用思考参数，DeepSeek 可开启，其他服务按兼容性设置'),
  })
  .strict()
export const updateConnectionSchema = createConnectionSchema
  .partial()
  .refine((x) => Object.keys(x).length > 0)
export const testConnectionSchema = z
  .object({ model: z.string().min(1).max(200).describe('要测试的模型，必须在连接目录中') })
  .strict()
