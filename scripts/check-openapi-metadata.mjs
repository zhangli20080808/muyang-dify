import assert from 'node:assert/strict'
import fs from 'node:fs'
const file = new URL('../apps/web/public/openapi/all.json', import.meta.url)
const doc = JSON.parse(fs.readFileSync(file, 'utf8'))
let missingTotal = 0
for (const [name, schema] of Object.entries(doc.components.schemas)) {
  const missing = []
  function visit(s, path) {
    if (!s || typeof s !== 'object' || s.$ref) return
    for (const [key, child] of Object.entries(s.properties ?? {})) {
      if (!child.description?.trim()) missing.push(path + '.' + key)
      visit(child, path + '.' + key)
    }
    if (s.items) visit(s.items, path + '[]')
    if (typeof s.additionalProperties === 'object') visit(s.additionalProperties, path + '.*')
    for (const kind of ['anyOf', 'oneOf', 'allOf'])
      (s[kind] ?? []).forEach((child, i) => visit(child, path + '.' + kind + '[' + i + ']'))
  }
  visit(schema, name)
  missingTotal += missing.length
  console.log(
    `${name}: 缺少 description 的属性数=${missing.length}，属性名=${JSON.stringify(missing)}`,
  )
}
const missingParameters = []
for (const [path, item] of Object.entries(doc.paths)) {
  for (const [method, op] of Object.entries(item)) {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue
    for (const p of op.parameters ?? [])
      if (!p.description?.trim())
        missingParameters.push(`${method.toUpperCase()} ${path} ${p.in}:${p.name}`)
  }
}
console.log(
  'parameters 缺少 description 的条目数=' +
    missingParameters.length +
    '，条目=' +
    JSON.stringify(missingParameters),
)
assert.equal(missingTotal, 0)
assert.deepEqual(missingParameters, [])

let missingTitles = 0,
  missingSchemaDescriptions = 0
function checkMetadata(schema) {
  if (!schema || typeof schema !== 'object' || schema.$ref) return
  if (!schema.title?.trim()) missingTitles++
  if (!schema.description?.trim()) missingSchemaDescriptions++
  if (schema.title) assert.match(schema.title, /^[\p{Script=Han}]{2,8}$/u)
  for (const child of Object.values(schema.properties ?? {})) checkMetadata(child)
  if (schema.items) checkMetadata(schema.items)
  if (typeof schema.additionalProperties === 'object') checkMetadata(schema.additionalProperties)
  for (const kind of ['anyOf', 'oneOf', 'allOf'])
    for (const child of schema[kind] ?? []) checkMetadata(child)
}
for (const schema of Object.values(doc.components.schemas)) checkMetadata(schema)
console.log(
  `模型及嵌套结构 title 缺失数=${missingTitles}，description 缺失数=${missingSchemaDescriptions}`,
)
assert.equal(missingTitles, 0)
assert.equal(missingSchemaDescriptions, 0)
for (const name of ['Login', 'App'])
  console.log(name + ' 完整 JSON:\n' + JSON.stringify(doc.components.schemas[name], null, 2))
