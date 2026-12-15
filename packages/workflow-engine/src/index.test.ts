import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import {
  appTemplate,
  initialDefinition,
  createNode,
  type Definition,
} from '@zhiliu/workflow-schema'
import {
  executeWorkflow,
  ExecutionError,
  OpenAICompatibleGateway,
  type ExecutionEvent,
} from './index'
const signal = () => new AbortController().signal
function simple() {
  const d = initialDefinition()
  const n = d.nodes.find((n) => n.kind === 'llm')!
  if (n.kind === 'llm') n.config.model = 'unit-model'
  return d
}
test('template, outputs and usage events; caller edits do not mutate active snapshot', async () => {
  const d = simple(),
    events: ExecutionEvent[] = []
  const result = await executeWorkflow(
    d,
    { query: 'hello' },
    {
      generate: async (request) => {
        assert.equal(request.userPrompt, 'hello')
        d.nodes.length = 0
        return { content: 'world', usage: { inputTokens: 2, outputTokens: 1 } }
      },
    },
    signal(),
    async (e) => {
      events.push(e)
    },
  )
  assert.deepEqual(result, { answer: 'world' })
  assert.equal(events.filter((e) => e.status === 'succeeded').length, 3)
  assert.equal(
    events.find((e) => e.nodeId === 'llm' && e.status === 'succeeded')?.usage?.inputTokens,
    2,
  )
})
function diamond(value: boolean): Definition {
  const start = createNode('start', 'start')
  if (start.kind === 'start')
    start.config.inputs = [{ name: 'flag', type: 'boolean', required: true }]
  const condition = createNode('condition', 'check')
  if (condition.kind === 'condition')
    condition.config = { ref: { nodeId: 'start', field: 'flag' }, operator: 'eq', value }
  const llms = ['yes', 'no', 'join'].map((id) => {
    const n = createNode('llm', id)
    if (n.kind === 'llm')
      n.config = { model: 'unit-model', systemPrompt: '', userPrompt: id, temperature: 0 }
    return n
  })
  const end = createNode('end', 'end')
  if (end.kind === 'end')
    end.config.outputs = [
      { name: 'answer', type: 'text', ref: { nodeId: 'join', field: 'content' } },
    ]
  return {
    nodes: [start, condition, ...llms, end],
    edges: [
      ['start', 'check', 'out'],
      ['check', 'yes', 'true'],
      ['check', 'no', 'false'],
      ['yes', 'join', 'out'],
      ['no', 'join', 'out'],
      ['join', 'end', 'out'],
    ].map(([source, target, sourceHandle], i) => ({
      id: 'e' + i,
      source,
      target,
      sourceHandle,
      targetHandle: 'in',
    })),
  }
}
for (const value of [true, false])
  test(`condition ${value} skips only inactive path and preserves shared merge`, async () => {
    const calls: string[] = [],
      events: ExecutionEvent[] = []
    const out = await executeWorkflow(
      diamond(value),
      { flag: true },
      {
        generate: async (request) => {
          calls.push(request.userPrompt)
          return { content: request.userPrompt }
        },
      },
      signal(),
      async (e) => {
        events.push(e)
      },
    )
    assert.deepEqual(calls, [value ? 'yes' : 'no', 'join'])
    assert.deepEqual(out, { answer: 'join' })
    assert.equal(events.filter((e) => e.status === 'skipped').length, 1)
  })
test('input validation rejects missing required and type mismatches before model invocation', async () => {
  let count = 0
  for (const input of [{}, { query: 1 }, { query: 'ok', extra: 1 }])
    await assert.rejects(
      executeWorkflow(
        simple(),
        input,
        {
          generate: async () => {
            count++
            return { content: '' }
          },
        },
        signal(),
      ),
      ExecutionError,
    )
  assert.equal(count, 0)
})
test('cancellation stops downstream nodes', async () => {
  const c = new AbortController(),
    events: ExecutionEvent[] = []
  await assert.rejects(
    executeWorkflow(
      simple(),
      { query: 'x' },
      {
        generate: async () => {
          c.abort()
          return { content: 'x' }
        },
      },
      c.signal,
      async (e) => {
        events.push(e)
      },
    ),
    (e) => e instanceof ExecutionError && e.code === 'CANCELLED',
  )
  assert.ok(!events.some((e) => e.nodeId === 'end'))
  assert.equal(events.at(-1)?.errorCode, 'CANCELLED')
})
test('model internal errors never enter event payload', async () => {
  const events: ExecutionEvent[] = []
  await assert.rejects(
    executeWorkflow(
      simple(),
      { query: 'x' },
      {
        generate: async () => {
          throw Error('private-provider-detail')
        },
      },
      signal(),
      async (e) => {
        events.push(e)
      },
    ),
    (e) => e instanceof ExecutionError && e.code === 'NODE_FAILED',
  )
  assert.ok(!JSON.stringify(events).includes('private-provider-detail'))
})
test('unsupported node rejects whole run before any external call', async () => {
  const d = simple()
  d.nodes.push(createNode('http', 'http'))
  d.edges.splice(
    1,
    1,
    { id: 'to-http', source: 'llm', target: 'http', sourceHandle: 'out', targetHandle: 'in' },
    { id: 'from-http', source: 'http', target: 'end', sourceHandle: 'out', targetHandle: 'in' },
  )
  const http = d.nodes.at(-1)!
  if (http.kind === 'http') http.config.url = 'https://example.invalid'
  await assert.rejects(
    executeWorkflow(d, { query: 'x' }, { generate: async () => assert.fail() }, signal()),
    (e) => e instanceof ExecutionError && e.code === 'UNSUPPORTED_NODE',
  )
})
test('OpenAI compatible adapter uses configured endpoint and rejects unlisted models without request', async () => {
  let calls = 0
  const gateway = new OpenAICompatibleGateway(
    { baseUrl: 'https://provider.invalid/v1', apiKey: 'unit-test-only', models: ['unit-model'] },
    async (url, init) => {
      calls++
      assert.equal(String(url), 'https://provider.invalid/v1/chat/completions')
      const body = JSON.parse(String(init?.body))
      assert.equal(body.model, 'unit-model')
      assert.equal(body.stream, false)
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'ok' } }],
          usage: { prompt_tokens: 2, completion_tokens: 3 },
        }),
        { status: 200 },
      )
    },
  )
  const request = {
    model: 'unit-model',
    systemPrompt: '',
    userPrompt: 'hello',
    temperature: 0,
    signal: signal(),
  }
  assert.equal((await gateway.generate(request)).content, 'ok')
  await assert.rejects(
    gateway.generate({ ...request, model: 'unknown' }),
    (e) => e instanceof ExecutionError && e.code === 'MODEL_NOT_CONFIGURED',
  )
  assert.equal(calls, 1)
})
test('adapter performs a real HTTP exchange with local fixture; provider error bodies are suppressed', async () => {
  let fail = false
  const server = createServer((req, res) => {
    assert.equal(req.url, '/v1/chat/completions')
    req.resume()
    req.on('end', () => {
      res.writeHead(fail ? 500 : 200, { 'Content-Type': 'application/json' })
      res.end(
        fail
          ? 'sensitive-upstream-error'
          : JSON.stringify({ choices: [{ message: { content: 'fixture-only' } }] }),
      )
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address() as { port: number },
      gateway = new OpenAICompatibleGateway({
        baseUrl: `http://127.0.0.1:${address.port}/v1`,
        apiKey: 'unit-test-only',
        models: ['unit-model'],
      })
    const request = {
      model: 'unit-model',
      systemPrompt: '',
      userPrompt: 'hello',
      temperature: 0,
      signal: signal(),
    }
    assert.equal((await gateway.generate(request)).content, 'fixture-only')
    fail = true
    await assert.rejects(
      gateway.generate(request),
      (e) => e instanceof ExecutionError && e.message === 'MODEL_REQUEST_FAILED',
    )
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
test('streaming adapter assembles text and usage without exposing reasoning content', async () => {
  const text = [
    'data: ' +
      JSON.stringify({
        choices: [{ delta: { content: 'hello ', reasoning_content: 'internal' } }],
      }) +
      '\n\n',
    'data: ' +
      JSON.stringify({
        choices: [{ delta: { content: 'world' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 2, completion_tokens: 3 },
      }) +
      '\n\n',
    'data: [DONE]\n\n',
  ].join('')
  const gateway = new OpenAICompatibleGateway(
    {
      baseUrl: 'https://provider.invalid',
      apiKey: 'fixture',
      models: ['unit-model'],
      tokenParameter: 'max_tokens',
      disableThinking: true,
    },
    async (_, init) => {
      const body = JSON.parse(String(init?.body))
      assert.equal(body.stream, true)
      assert.equal(body.max_tokens, 2048)
      return new Response(text, { status: 200 })
    },
  )
  const deltas: string[] = []
  const output = await gateway.generate({
    model: 'unit-model',
    systemPrompt: '',
    userPrompt: 'hello',
    temperature: 0,
    signal: signal(),
    onDelta: async (content) => {
      deltas.push(content)
    },
  })
  assert.equal(output.content, 'hello world')
  assert.equal(output.usage?.outputTokens, 3)
  assert.equal(deltas.at(-1), 'hello world')
  assert.ok(!JSON.stringify(deltas).includes('internal'))
})

test('chat adapter classifies supplier 401 without exposing credentials or error body', async () => {
  const gateway = new OpenAICompatibleGateway(
    { baseUrl: 'https://provider.invalid', apiKey: 'fixture-only', models: ['test'] },
    (async () => Response.json({ error: { message: 'private' } }, { status: 401 })) as typeof fetch,
  )
  await assert.rejects(
    gateway.generate({
      model: 'test',
      systemPrompt: '',
      userPrompt: 'test',
      temperature: 0,
      signal: new AbortController().signal,
    }),
    { message: 'MODEL_AUTHENTICATION_FAILED' },
  )
})

test('knowledge template passes numbered context and source metadata to the answer', async () => {
  const d = appTemplate('knowledge')
  for (const n of d.nodes) {
    if (n.kind === 'knowledge') n.config.knowledgeBaseId = 'manual'
    if (n.kind === 'llm') n.config.model = 'fixture'
  }
  const out = await executeWorkflow(
    d,
    { query: '假期' },
    {
      generate: async (r) => {
        assert.match(r.userPrompt, /\[1\] 假期/)
        return { content: '3 天 [1]' }
      },
    },
    signal(),
    async () => {},
    async () => ({ content: '[1] 假期 3 天', sources: '[{"documentName":"guide"}]', count: 1 }),
  )
  assert.deepEqual(out, { answer: '3 天 [1]', sources: '[{"documentName":"guide"}]' })
})
test('catalog validates model-selected IDs and only sends a read-only result', async () => {
  const d = appTemplate('tool')
  for (const n of d.nodes) if (n.kind === 'llm') n.config.model = 'fixture'
  let calls = 0
  const result = await executeWorkflow(
    d,
    { query: 'B101' },
    { generate: async (r) => ({ content: ++calls === 1 ? '{"lookup":"B101"}' : r.userPrompt }) },
    signal(),
    async () => {},
  )
  assert.match(String(result.answer), /馆藏 3 本/)
  assert.equal(calls, 2)
  await assert.rejects(
    executeWorkflow(
      d,
      { query: 'bad' },
      { generate: async () => ({ content: '{"lookup":"other"}' }) },
      signal(),
      async () => {},
    ),
  )
})
