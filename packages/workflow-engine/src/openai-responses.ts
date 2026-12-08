import { ExecutionError, type ModelGateway, type ModelRequest } from './index'

const count = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined

function result(body: any) {
  if (body?.status === 'incomplete') throw new ExecutionError('MODEL_OUTPUT_TRUNCATED')
  if (body?.status === 'failed' || body?.error) throw new ExecutionError('MODEL_REQUEST_FAILED')
  if (body?.status !== 'completed' || !Array.isArray(body.output))
    throw new ExecutionError('INVALID_MODEL_OUTPUT')
  const parts = body.output
    .filter((item: any) => item.type === 'message')
    .flatMap((item: any) => (Array.isArray(item.content) ? item.content : []))
  if (parts.some((part: any) => part.type === 'refusal')) throw new ExecutionError('MODEL_REFUSED')
  const content = parts
    .filter((part: any) => part.type === 'output_text')
    .map((part: any) => {
      if (typeof part.text !== 'string') throw new ExecutionError('INVALID_MODEL_OUTPUT')
      return part.text
    })
    .join('')
  if (!content || content.length > 200000) throw new ExecutionError('INVALID_MODEL_OUTPUT')
  return {
    content,
    usage: {
      inputTokens: count(body.usage?.input_tokens),
      outputTokens: count(body.usage?.output_tokens),
    },
  }
}

/** Text-only Responses adapter. Credentials and endpoint come exclusively from the server. */
export class OpenAIResponsesGateway implements ModelGateway {
  constructor(
    private settings: {
      baseUrl: string
      apiKey: string
      models: string[]
      timeoutMs?: number
      maxTokens?: number
    },
    private fetcher: typeof fetch = fetch,
  ) {}

  async generate(request: ModelRequest) {
    if (!this.settings.apiKey || !this.settings.models.includes(request.model))
      throw new ExecutionError('MODEL_NOT_CONFIGURED')
    const base = new URL(this.settings.baseUrl.replace(/\/?$/, '/'))
    if (
      !['https:', 'http:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new ExecutionError('INVALID_MODEL_ENDPOINT')
    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), this.settings.timeoutMs ?? 60000)
    const signal = AbortSignal.any([request.signal, timeout.signal])
    try {
      const response = await this.fetcher(new URL('responses', base), {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          Authorization: `Bearer ${this.settings.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: request.model,
          instructions: request.systemPrompt,
          input: request.userPrompt,
          max_output_tokens: this.settings.maxTokens ?? 2048,
          store: false,
          stream: !!request.onDelta,
        }),
      })
      if (!response.ok) {
        let quota = false
        if (response.status === 429) {
          try {
            const error = JSON.parse(await this.readLimited(response))?.error
            quota =
              error?.type === 'insufficient_quota' ||
              ['insufficient_quota', 'credit_balance_exhausted'].includes(error?.code)
          } catch {
            /* Provider text is never forwarded or logged. */
          }
        } else await response.body?.cancel().catch(() => {})
        throw new ExecutionError(
          quota
            ? 'MODEL_QUOTA_EXCEEDED'
            : response.status === 429
              ? 'MODEL_RATE_LIMITED'
              : 'MODEL_REQUEST_FAILED',
        )
      }
      if (!request.onDelta) return result(JSON.parse(await this.readLimited(response)))
      return await this.readStream(response, request.onDelta)
    } catch (error) {
      if (request.signal.aborted) throw new ExecutionError('CANCELLED')
      if (signal.aborted) throw new ExecutionError('MODEL_TIMEOUT')
      if (error instanceof ExecutionError) throw error
      throw new ExecutionError('MODEL_UNAVAILABLE')
    } finally {
      clearTimeout(timer)
    }
  }

  private async readLimited(response: Response) {
    if (!response.body) throw new ExecutionError('INVALID_MODEL_OUTPUT')
    const reader = response.body.getReader(),
      decoder = new TextDecoder()
    let text = ''
    try {
      while (true) {
        const next = await reader.read()
        if (next.done) break
        text += decoder.decode(next.value, { stream: true })
        if (text.length > 1048576) throw new ExecutionError('INVALID_MODEL_OUTPUT')
      }
      return text + decoder.decode()
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }

  private async readStream(response: Response, onDelta: (text: string) => Promise<void>) {
    if (!response.body) throw new ExecutionError('INVALID_MODEL_OUTPUT')
    const reader = response.body.getReader(),
      decoder = new TextDecoder()
    let buffer = '',
      content = '',
      pending = 0,
      last = 0
    const event = async (block: string) => {
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n')
      if (!data) return
      const item = JSON.parse(data)
      if (item.type === 'response.output_text.delta') {
        if (typeof item.delta !== 'string') throw new ExecutionError('INVALID_MODEL_OUTPUT')
        content += item.delta
        pending += item.delta.length
        if (content.length > 200000) throw new ExecutionError('INVALID_MODEL_OUTPUT')
        if (pending >= 64 || Date.now() - last >= 100) {
          await onDelta(content)
          pending = 0
          last = Date.now()
        }
      }
      if (item.type === 'error' || item.type === 'response.failed')
        throw new ExecutionError('MODEL_REQUEST_FAILED')
      if (item.type === 'response.incomplete') throw new ExecutionError('MODEL_OUTPUT_TRUNCATED')
      if (item.type === 'response.completed') {
        const final = result(item.response)
        if (content && content !== final.content) throw new ExecutionError('INVALID_MODEL_OUTPUT')
        if (pending || !content) await onDelta(final.content)
        return final
      }
    }
    try {
      while (true) {
        const next = await reader.read()
        buffer += next.done ? decoder.decode() : decoder.decode(next.value, { stream: true })
        buffer = buffer.replace(/\r\n/g, '\n')
        if (buffer.length > 1048576) throw new ExecutionError('INVALID_MODEL_OUTPUT')
        let boundary: number
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const final = await event(block)
          if (final) return final
        }
        if (next.done) {
          if (buffer.trim()) {
            const final = await event(buffer)
            if (final) return final
          }
          throw new ExecutionError('MODEL_STREAM_INTERRUPTED')
        }
      }
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }
}
