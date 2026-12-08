import { ExecutionError, type ModelGateway, type ModelRequest } from './index'
export class OpenAICompatibleGateway implements ModelGateway {
  constructor(
    private settings: {
      baseUrl: string
      apiKey: string
      models: string[]
      timeoutMs?: number
      maxTokens?: number
      tokenParameter?: 'max_tokens' | 'max_completion_tokens'
      disableThinking?: boolean
    },
    private fetcher: typeof fetch = fetch,
  ) {}
  async generate(request: ModelRequest) {
    if (!this.settings.apiKey || !this.settings.models.includes(request.model))
      throw new ExecutionError('MODEL_NOT_CONFIGURED')
    const base = new URL(
      this.settings.baseUrl.endsWith('/') ? this.settings.baseUrl : this.settings.baseUrl + '/',
    )
    if (
      !['https:', 'http:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash
    )
      throw new ExecutionError('INVALID_MODEL_ENDPOINT')
    // Endpoint and credentials are supplied by server configuration, never node data.
    const signal = AbortSignal.any([
      request.signal,
      AbortSignal.timeout(this.settings.timeoutMs ?? 60000),
    ])
    try {
      const response = await this.fetcher(new URL('chat/completions', base), {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          Authorization: `Bearer ${this.settings.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: request.model,
          messages: [
            { role: 'system', content: request.systemPrompt },
            { role: 'user', content: request.userPrompt },
          ],
          temperature: request.temperature,
          [this.settings.tokenParameter ?? 'max_completion_tokens']:
            this.settings.maxTokens ?? 2048,
          ...(this.settings.disableThinking ? { thinking: { type: 'disabled' } } : {}),
          stream: !!request.onDelta,
          ...(request.onDelta ? { stream_options: { include_usage: true } } : {}),
        }),
      })
      if (!response.ok)
        throw new ExecutionError(
          response.status === 401
            ? 'MODEL_AUTHENTICATION_FAILED'
            : response.status === 429
              ? 'MODEL_RATE_LIMITED'
              : 'MODEL_REQUEST_FAILED',
        )
      if (request.onDelta) return await this.readStream(response, request.onDelta)
      const body = await response.json()
      if (body?.choices?.[0]?.finish_reason === 'length')
        throw new ExecutionError('MODEL_OUTPUT_TRUNCATED')
      const content = body?.choices?.[0]?.message?.content
      if (typeof content !== 'string') throw new ExecutionError('INVALID_MODEL_OUTPUT')
      const count = (v: unknown) =>
        typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : undefined
      return {
        content,
        usage: {
          inputTokens: count(body.usage?.prompt_tokens),
          outputTokens: count(body.usage?.completion_tokens),
        },
      }
    } catch (e) {
      if (request.signal.aborted) throw new ExecutionError('CANCELLED')
      if (signal.aborted) throw new ExecutionError('MODEL_TIMEOUT')
      if (e instanceof ExecutionError) throw e
      throw new ExecutionError('MODEL_UNAVAILABLE')
    }
  }
  private async readStream(response: Response, onDelta: (text: string) => Promise<void>) {
    if (!response.body) throw new ExecutionError('INVALID_MODEL_OUTPUT')
    const reader = response.body.getReader(),
      decoder = new TextDecoder()
    let buffer = '',
      content = '',
      pending = 0,
      last = 0,
      finished = false
    let usage: { inputTokens?: number; outputTokens?: number } | undefined
    try {
      while (true) {
        const next = await reader.read()
        if (next.done) break
        buffer += decoder.decode(next.value, { stream: true })
        buffer = buffer.replace(/\r\n/g, '\n')
        if (buffer.length > 1048576) throw new ExecutionError('INVALID_MODEL_OUTPUT')
        let boundary: number
        while ((boundary = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const data = block
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim())
            .join('\n')
          if (!data) continue
          if (data === '[DONE]') {
            finished = true
            continue
          }
          const chunk = JSON.parse(data)
          if (chunk.error) throw new ExecutionError('MODEL_REQUEST_FAILED')
          const choice = chunk.choices?.[0]
          if (choice?.finish_reason === 'stop') finished = true
          if (choice?.finish_reason === 'length') throw new ExecutionError('MODEL_OUTPUT_TRUNCATED')
          const delta = choice?.delta?.content
          if (typeof delta === 'string') {
            content += delta
            pending += delta.length
            if (content.length > 200000) throw new ExecutionError('INVALID_MODEL_OUTPUT')
            if (pending >= 64 || Date.now() - last >= 100) {
              await onDelta(content)
              pending = 0
              last = Date.now()
            }
          }
          if (chunk.usage) {
            const count = (v: unknown) =>
              typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : undefined
            usage = {
              inputTokens: count(chunk.usage.prompt_tokens),
              outputTokens: count(chunk.usage.completion_tokens),
            }
          }
        }
      }
      if (!finished) throw new ExecutionError('MODEL_STREAM_INTERRUPTED')
      if (pending) await onDelta(content)
      return { content, usage }
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }
}
