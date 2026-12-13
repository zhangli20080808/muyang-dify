import spec from '../../../../public/openapi/all.json'
import { CodeTabs } from '../reader/code-block'

type Schema = {
  $ref?: string
  type?: string
  properties?: Record<string, Schema>
  items?: Schema
  enum?: unknown[]
  example?: unknown
  default?: unknown
  allOf?: Schema[]
  oneOf?: Schema[]
}
type Media = { schema?: Schema; example?: unknown }
type Operation = {
  requestBody?: { content?: Record<string, Media> }
  responses?: Record<string, { content?: Record<string, Media>; description?: string }>
}
const schemas = spec.components.schemas as Record<string, Schema>
function sample(schema?: Schema, depth = 0): unknown {
  if (!schema || depth > 4) return '示例'
  if (schema.example !== undefined) return schema.example
  if (schema.default !== undefined) return schema.default
  if (schema.enum?.length) return schema.enum[0]
  if (schema.$ref) return sample(schemas[schema.$ref.split('/').pop() ?? ''], depth + 1)
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map((part) => sample(part, depth + 1)))
  if (schema.oneOf) return sample(schema.oneOf[0], depth + 1)
  if (schema.type === 'object' || schema.properties)
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([key, value]) => [
        key,
        sample(value, depth + 1),
      ]),
    )
  if (schema.type === 'array') return [sample(schema.items, depth + 1)]
  if (schema.type === 'integer' || schema.type === 'number') return 1
  if (schema.type === 'boolean') return true
  return '示例值'
}
export function FeatureExample({
  method,
  path,
  auth,
}: {
  method: string
  path: string
  auth: string
}) {
  const item = (spec.paths as Record<string, Record<string, Operation>>)[path]
  const op = item?.[method.toLowerCase()]
  if (!op) return null
  const success = Object.keys(op.responses ?? {}).find((key) => /^2\d\d$/.test(key))
  const media = op.requestBody?.content
  const content = media?.['application/json']
  const headers = auth.includes('Bearer') ? " -H 'Authorization: Bearer YOUR_TOKEN'" : ''
  const body = content
    ? " -H 'Content-Type: application/json' -d '替换为符合请求模型的 JSON'"
    : media
      ? ' # 请求体格式见接口定义'
      : ''
  const request = `curl -i -X ${method} 'http://127.0.0.1:4301${path.replace(/\{([^}]+)\}/g, 'YOUR_$1')}'${headers}${body}`
  const response = success ? op.responses?.[success] : undefined
  const responseMedia = response?.content?.['application/json']
  const example = responseMedia
    ? JSON.stringify(responseMedia.example ?? sample(responseMedia.schema), null, 2)
    : `HTTP ${success ?? '2xx'} · ${response?.description ?? '成功'}`
  return (
    <CodeTabs
      label="接口示例"
      examples={[
        { id: 'request', title: '请求模板', text: request, language: 'bash' },
        {
          id: 'response',
          title: '响应结构示意',
          text: example,
          language: responseMedia ? 'json' : 'text',
        },
      ]}
    />
  )
}
