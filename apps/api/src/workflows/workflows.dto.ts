import { z } from 'zod'
import { definitionSchema } from '@zhiliu/workflow-schema'
export const draftSchema = z
  .object({
    schemaVersion: z.literal(1).describe('协议版本，目前固定为 1'),
    definition: definitionSchema.describe('流程定义，包含节点与连线；图语义由服务端进一步校验'),
  })
  .strict()
export type SaveDraftDto = z.infer<typeof draftSchema>
