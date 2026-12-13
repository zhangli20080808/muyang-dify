import { z } from 'zod'
export const runInputSchema = z
  .object({
    revision: z
      .number()
      .int()
      .positive()
      .describe('草稿修订号，必须是正整数且与当前已保存草稿一致'),
    inputs: z
      .record(z.union([z.string().max(20000), z.number().finite(), z.boolean()]))
      .describe('运行输入，变量名映射到文本、有限数字或布尔值，文本最多 20000 字符'),
  })
  .strict()
export const eventCursorSchema = z
  .object({
    after: z.coerce
      .number()
      .int()
      .min(0)
      .default(0)
      .describe('事件回放游标，大于等于 0 的整数，默认 0，仅接收此序号之后的事件'),
  })
  .strict()
