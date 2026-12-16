import { z } from 'zod'
export function config() {
  return z
    .object({
      OLLAMA_CHAT_MODELS: z.string().default(''),
      OLLAMA_BASE_URL: z.string().url().default('http://127.0.0.1:11434'),
      MODEL_ENCRYPTION_KEY: z
        .string()
        .regex(/^[a-f0-9]{64}$/i)
        .optional(),
      MODEL_PROXY_URL: z
        .string()
        .url()
        .refine(
          (value) => ['http:', 'https:'].includes(new URL(value).protocol),
          '模型代理只支持 HTTP/HTTPS',
        )
        .optional(),
      MODEL_ALLOWED_HOSTS: z
        .string()
        .default('api.deepseek.com,api.openai.com,open.bigmodel.cn,dashscope.aliyuncs.com'),
      MODEL_BASE_URL: z.string().url().default('https://api.deepseek.com'),
      MODEL_API_KEY: z.string().optional(),
      MODEL_IDS: z.string().default('deepseek-flash'),
      MODEL_TOKEN_PARAMETER: z.enum(['max_tokens', 'max_completion_tokens']).default('max_tokens'),
      MODEL_DISABLE_THINKING: z.enum(['true', 'false']).default('true'),
      MODEL_TIMEOUT_MS: z.coerce.number().int().min(1000).max(180000).default(60000),
      MODEL_MAX_TOKENS: z.coerce.number().int().min(1).max(8192).default(2048),
      DATABASE_URL: z.string().url(),
      API_PORT: z.coerce.number().int().min(1024).max(65535).default(4301),
      APP_ORIGIN: z.string().url(),
      JWT_SECRET: z.string().min(32),
      QDRANT_URL: z.string().url(),
      QDRANT_API_KEY: z.string().min(16),
    })
    .parse(process.env)
}
