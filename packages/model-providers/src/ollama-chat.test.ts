import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OllamaChatGateway } from './ollama-chat'
import type { config } from '@zhiliu/config'
const settings = {
  OLLAMA_BASE_URL: 'http://127.0.0.1:11434',
  OLLAMA_CHAT_MODELS: 'qwen3.5:0.8b',
  MODEL_TIMEOUT_MS: 1000,
  MODEL_MAX_TOKENS: 64,
} as ReturnType<typeof config>
const input = () => ({
  model: 'qwen3.5:0.8b',
  systemPrompt: '仅依据资料回答',
  userPrompt: '保修三年',
  temperature: 0,
  signal: new AbortController().signal,
})
test('local chat uses native endpoint without cloud authorization and returns usage', async () => {
  let delta = ''
  const g = new OllamaChatGateway(settings, async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat')
    assert.equal(new Headers(init?.headers).has('Authorization'), false)
    const body = JSON.parse(init!.body as string)
    assert.equal(body.think, false)
    assert.equal(body.stream, false)
    assert.equal(body.messages[1].content, '保修三年')
    return Response.json({
      done: true,
      done_reason: 'stop',
      message: { content: '三年' },
      prompt_eval_count: 10,
      eval_count: 2,
    })
  })
  const result = await g.generate({
    ...input(),
    onDelta: async (text) => {
      delta += text
    },
  })
  assert.equal(result.content, '三年')
  assert.equal(delta, '三年')
  assert.equal(result.usage.inputTokens, 10)
})
test('local chat rejects unlisted models, incomplete and truncated generation', async () => {
  await assert.rejects(
    () => new OllamaChatGateway(settings).generate({ ...input(), model: 'not-allowed' }),
    { message: 'MODEL_NOT_ALLOWED' },
  )
  for (const data of [
    { done: false, message: { content: 'partial' } },
    { done: true, message: { content: '' } },
  ])
    await assert.rejects(
      () => new OllamaChatGateway(settings, async () => Response.json(data)).generate(input()),
      { message: 'INVALID_MODEL_OUTPUT' },
    )
  await assert.rejects(
    () =>
      new OllamaChatGateway(settings, async () =>
        Response.json({ done: true, done_reason: 'length', message: { content: 'partial' } }),
      ).generate(input()),
    { message: 'MODEL_OUTPUT_TRUNCATED' },
  )
})
test('local chat redacts errors and preserves cancellation', async () => {
  await assert.rejects(
    () =>
      new OllamaChatGateway(
        settings,
        async () => new Response('private body', { status: 500 }),
      ).generate(input()),
    { message: 'OLLAMA_CHAT_FAILED' },
  )
  const abort = new AbortController()
  abort.abort()
  await assert.rejects(
    () =>
      new OllamaChatGateway(settings, async () => {
        throw Error('secret')
      }).generate({ ...input(), signal: abort.signal }),
    { message: 'CANCELLED' },
  )
})
