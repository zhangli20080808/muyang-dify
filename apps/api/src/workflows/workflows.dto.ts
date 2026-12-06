import { z } from 'zod'
import { definitionSchema } from '@zhiliu/workflow-schema'
export const draftSchema = z
  .object({ schemaVersion: z.literal(1), definition: definitionSchema })
  .strict()
export type SaveDraftDto = z.infer<typeof draftSchema>
