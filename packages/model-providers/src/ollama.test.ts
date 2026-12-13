import { test } from 'node:test'
import assert from 'node:assert/strict'
import { embedOllama } from './ollama'
test('Ollama embeds batches without secrets and rejects silent truncation', async () => {
  const result = await embedOllama(
    'http://127.0.0.1:11434',
    'local',
    ['资料', '问题'],
    3,
    undefined,
    async (url, init) => {
      assert.equal(String(url), 'http://127.0.0.1:11434/api/embed')
      const body = JSON.parse(init!.body as string)
      assert.equal(body.truncate, false)
      assert.deepEqual(body.input, ['资料', '问题'])
      assert.equal(new Headers(init?.headers).has('Authorization'), false)
      return Response.json({
        embeddings: [
          [1, 0, 0],
          [0, 1, 0],
        ],
      })
    },
  )
  assert.equal(result.length, 2)
})
test('Ollama distinguishes missing models and invalid vector dimensions', async () => {
  await assert.rejects(
    () =>
      embedOllama(
        'http://localhost:11434',
        'missing',
        ['x'],
        3,
        undefined,
        async () => new Response('private provider body', { status: 404 }),
      ),
    { message: 'OLLAMA_MODEL_NOT_FOUND' },
  )
  await assert.rejects(
    () =>
      embedOllama('http://localhost:11434', 'local', ['x'], 3, undefined, async () =>
        Response.json({ embeddings: [[1, 2]] }),
      ),
    { message: 'INVALID_EMBEDDING_DIMENSIONS' },
  )
  await assert.rejects(
    () =>
      embedOllama('http://localhost:11434', 'local', ['x'], 3, undefined, async () => {
        throw new Error('sensitive body')
      }),
    { message: 'OLLAMA_UNAVAILABLE' },
  )
})
