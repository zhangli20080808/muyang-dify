import type { ModelGateway, ModelRequest } from './index'
// 固定的示例目录。模型只能选择书号，不能指定任意函数、地址或数据库语句。
const books = new Map([
  ['B101', '数据库入门，馆藏 3 本'],
  ['B102', '工作流实践，馆藏 0 本'],
])
export async function withCatalog(gateway: ModelGateway, request: ModelRequest) {
  const choice = await gateway.generate({
    ...request,
    onDelta: undefined,
    systemPrompt:
      '只返回 JSON。查询书号库存时返回 {"lookup":"B101"}（换成用户提供的书号），其他问题返回 {}。',
  })
  let call: unknown
  try {
    call = JSON.parse(choice.content.trim().replace(/^\x60{3}(json)?|\x60{3}$/g, ''))
  } catch {
    throw Error('invalid tool request')
  }
  if (!call || typeof call !== 'object' || Array.isArray(call)) throw Error('invalid tool request')
  let result = ''
  if ('lookup' in call) {
    if (typeof call.lookup !== 'string' || !/^B\d{3}$/.test(call.lookup))
      throw Error('invalid book')
    result = '\n只读目录返回：' + call.lookup + ' ' + (books.get(call.lookup) ?? '未找到此书号')
  }
  request.signal.throwIfAborted()
  const answer = await gateway.generate({ ...request, userPrompt: request.userPrompt + result })
  return {
    ...answer,
    usage: {
      inputTokens: (choice.usage?.inputTokens ?? 0) + (answer.usage?.inputTokens ?? 0),
      outputTokens: (choice.usage?.outputTokens ?? 0) + (answer.usage?.outputTokens ?? 0),
    },
  }
}
