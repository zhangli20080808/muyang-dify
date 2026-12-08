import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OpenAIResponsesGateway } from './openai-responses'
const settings = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: 'fixture-only',
  models: ['codex-fixture'],
}
const request = () => ({
  model: 'codex-fixture',
  systemPrompt: 'system',
  userPrompt: 'question',
  temperature: 1,
  signal: new AbortController().signal,
})
const completed = (text = '你好') => ({
  status: 'completed',
  output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
  usage: { input_tokens: 7, output_tokens: 3 },
})
const gateway = (body: unknown, status = 200) =>
  new OpenAIResponsesGateway(settings, (async () =>
    Response.json(body, { status })) as typeof fetch)
function stream(events: unknown[], terminate = true) {
  const text =
    events.map((e) => 'data: ' + JSON.stringify(e)).join('\r\n\r\n') + (terminate ? '\r\n\r\n' : '')
  const bytes = new TextEncoder().encode(text)
  return new Response(
    new ReadableStream({
      start(c) {
        // Split UTF-8 and CRLF boundaries deliberately.
        for (let i = 0; i < bytes.length; i += 3) c.enqueue(bytes.slice(i, i + 3))
        c.close()
      },
    }),
  )
}
test('Responses payload uses instructions/input, disables storage and omits unsupported sampling/thinking parameters', async () => {
  const g = new OpenAIResponsesGateway(settings, (async (url, init) => {
    assert.equal(String(url), 'https://api.openai.com/v1/responses')
    assert.equal(init?.redirect, 'error')
    const body = JSON.parse(init!.body as string)
    assert.deepEqual(body, {
      model: 'codex-fixture',
      instructions: 'system',
      input: 'question',
      max_output_tokens: 2048,
      store: false,
      stream: false,
    })
    return Response.json(completed())
  }) as typeof fetch)
  assert.deepEqual(await g.generate(request()), {
    content: '你好',
    usage: { inputTokens: 7, outputTokens: 3 },
  })
})
test('semantic SSE joins deltas, skips reasoning and validates terminal response and usage', async () => {
  const deltas: string[] = []
  const g = new OpenAIResponsesGateway(settings, (async () =>
    stream(
      [
        { type: 'response.reasoning_summary_text.delta', delta: 'private reasoning' },
        { type: 'response.output_text.delta', delta: '你' },
        { type: 'response.output_text.delta', delta: '好' },
        { type: 'response.completed', response: completed() },
      ],
      false,
    )) as typeof fetch)
  const r = await g.generate({
    ...request(),
    onDelta: async (s) => {
      deltas.push(s)
    },
  })
  assert.equal(r.content, '你好')
  assert.equal(deltas.at(-1), '你好')
  assert.ok(deltas.every((d) => !d.includes('private')))
  assert.equal(r.usage.outputTokens, 3)
})
for (const [event, code] of [
  [{ type: 'response.failed', response: { error: { message: 'secret' } } }, 'MODEL_REQUEST_FAILED'],
  [{ type: 'response.incomplete' }, 'MODEL_OUTPUT_TRUNCATED'],
  [{ type: 'error', message: 'secret' }, 'MODEL_REQUEST_FAILED'],
  [{ type: 'response.output_text.delta', delta: 'partial' }, 'MODEL_STREAM_INTERRUPTED'],
] as const)
  test('SSE failure ' + code, async () => {
    const g = new OpenAIResponsesGateway(settings, (async () => stream([event])) as typeof fetch)
    await assert.rejects(g.generate({ ...request(), onDelta: async () => {} }), { message: code })
  })
test('non-stream incomplete, failed, empty, refusal and malformed output cannot succeed', async () => {
  for (const [body, code] of [
    [{ status: 'incomplete' }, 'MODEL_OUTPUT_TRUNCATED'],
    [{ status: 'failed', error: { message: 'secret' } }, 'MODEL_REQUEST_FAILED'],
    [completed(''), 'INVALID_MODEL_OUTPUT'],
    [
      { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] },
      'MODEL_REFUSED',
    ],
    [{ status: 'in_progress' }, 'INVALID_MODEL_OUTPUT'],
  ] as const)
    await assert.rejects(gateway(body).generate(request()), { message: code })
})
test('HTTP failures are redacted and distinguish rate limiting', async () => {
  await assert.rejects(gateway({ secret: 'hidden' }, 429).generate(request()), {
    message: 'MODEL_RATE_LIMITED',
  })
  await assert.rejects(gateway({ secret: 'hidden' }, 401).generate(request()), {
    message: 'MODEL_REQUEST_FAILED',
  })
})
test('model allowlist, cancellation and timeout', async () => {
  await assert.rejects(gateway(completed()).generate({ ...request(), model: 'unknown' }), {
    message: 'MODEL_NOT_CONFIGURED',
  })
  const fetcher = (async (_: unknown, init: RequestInit) => {
    const signal = init.signal!
    if (signal.aborted) throw signal.reason
    await new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
    )
    return Response.json(completed())
  }) as typeof fetch
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    new OpenAIResponsesGateway(settings, fetcher).generate({
      ...request(),
      signal: controller.signal,
    }),
    { message: 'CANCELLED' },
  )
  // Keep the process alive while AbortSignal.timeout's unref timer is pending.
  const timer = setInterval(() => {}, 50)
  try {
    await assert.rejects(
      new OpenAIResponsesGateway({ ...settings, timeoutMs: 5 }, fetcher).generate(request()),
      { message: 'MODEL_TIMEOUT' },
    )
  } finally {
    clearInterval(timer)
  }
})
test('oversized or inconsistent final text cannot succeed', async () => {
  await assert.rejects(gateway(completed('a'.repeat(200001))).generate(request()), {
    message: 'INVALID_MODEL_OUTPUT',
  })
  const g = new OpenAIResponsesGateway(settings, (async () =>
    stream([
      { type: 'response.output_text.delta', delta: 'different' },
      { type: 'response.completed', response: completed() },
    ])) as typeof fetch)
  await assert.rejects(g.generate({ ...request(), onDelta: async () => {} }), {
    message: 'INVALID_MODEL_OUTPUT',
  })
})

test('insufficient balance is distinct from transient rate limiting without exposing provider details', async () => {
  await assert.rejects(
    gateway(
      {
        error: {
          type: 'insufficient_quota',
          code: 'credit_balance_exhausted',
          message: 'sensitive',
        },
      },
      429,
    ).generate(request()),
    { message: 'MODEL_QUOTA_EXCEEDED' },
  )
})
