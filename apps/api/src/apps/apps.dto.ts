import { z } from 'zod'
export const appFields = {
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500).default(''),
}
export const createAppSchema = z.object({ ...appFields, type: z.literal('workflow') }).strict()
export const updateAppSchema = z.object(appFields).partial().strict()
export const listAppsSchema = z
  .object({
    search: z.string().max(60).optional(),
    archived: z.enum(['true', 'false']).default('false'),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().max(1000).optional(),
  })
  .strict()
export type CreateAppDto = z.infer<typeof createAppSchema>
export type UpdateAppDto = z.infer<typeof updateAppSchema>
export type ListAppsDto = z.infer<typeof listAppsSchema>
