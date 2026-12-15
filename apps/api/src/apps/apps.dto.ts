import { z } from 'zod'

/** 应用的公共字段定义，被创建和更新 schema 复用 */
export const appFields = {
  name: z.string().trim().min(1).max(60).describe('应用名称，1–60 字符，首尾空白自动去除'), // 应用名称：去除首尾空白，1-60 字符
  description: z
    .string()
    .max(500)
    .default('')
    .describe('应用描述，最多 500 字符，省略时为空字符串'), // 应用描述：最多 500 字符，默认为空字符串
}

/** 创建应用请求体校验，type 固定为 'workflow'，不允许额外字段 */
export const createAppSchema = z
  .object({
    ...appFields,
    template: z
      .enum(['chat', 'knowledge', 'tool'])
      .optional()
      .describe('选择对话、知识问答或工具示例'),
    type: z.literal('workflow').describe('应用类型，目前必须填写 workflow'),
  })
  .strict()

/** 更新应用请求体校验，所有字段均为可选，不允许额外字段 */
export const updateAppSchema = z
  .object({
    name: appFields.name
      .optional()
      .describe('应用名称，可省略；提供时为 1–60 字符，首尾空白自动去除'),
    description: appFields.description
      .optional()
      .describe('应用描述，可省略；提供时最多 500 字符，空字符串表示清空描述'),
  })
  .strict()

/** 应用列表查询参数校验（支持游标分页） */
export const listAppsSchema = z
  .object({
    search: z
      .string()
      .max(60)
      .optional()
      .describe('搜索关键词，可省略，最多 60 字符，按应用名称搜索'), // 可选的搜索关键词
    archived: z
      .enum(['true', 'false'])
      .default('false')
      .describe('归档筛选，true 查询已归档应用，false 查询正常应用，默认为 false'), // 是否筛选已归档应用，默认 false
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20)
      .describe('每页数量，1–100 的整数，默认 20，查询字符串会转换为数字'), // 每页数量：自动转为整数，1-100，默认 20
    cursor: z
      .string()
      .max(1000)
      .optional()
      .describe('分页游标，可省略，最多 1000 字符，使用上一页响应中的 nextCursor'), // 游标分页标记，用于获取下一页
  })
  .strict() // 不允许出现未定义的额外字段

/** 从 schema 自动推导的 TypeScript 类型 */
export type CreateAppDto = z.infer<typeof createAppSchema>
export type UpdateAppDto = z.infer<typeof updateAppSchema>
export type ListAppsDto = z.infer<typeof listAppsSchema>
