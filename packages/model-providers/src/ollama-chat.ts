import { ExecutionError, type ModelGateway, type ModelRequest } from '@zhiliu/workflow-engine'
import type { config } from '@zhiliu/config'
type Settings = ReturnType<typeof config>
export async function localChatModels(s: Settings): Promise<string[]> {
  const allowed = s.OLLAMA_CHAT_MODELS.split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  if (!allowed.length) return []
  try {
    const r = await fetch(s.OLLAMA_BASE_URL.replace(/\/$/, '') + '/api/tags', {
      signal: AbortSignal.timeout(2000),
      redirect: 'error',
    })
    if (!r.ok) return []
    const data = (await r.json()) as { models?: { name: string; capabilities?: string[] }[] }
    return allowed.filter((name) =>
      data.models?.some(
        (m) => m.name === name && (!m.capabilities || m.capabilities.includes('completion')),
      ),
    )
  } catch {
    return []
  }
}
export class OllamaChatGateway implements ModelGateway {
  constructor(
    private s: Settings,
    private fetcher: typeof fetch = fetch,
  ) {}
  async generate(request: ModelRequest) {
    if (
      !this.s.OLLAMA_CHAT_MODELS.split(',')
        .map((x) => x.trim())
        .includes(request.model)
    )
      throw new ExecutionError('MODEL_NOT_ALLOWED')
    try {
      const r = await this.fetcher(this.s.OLLAMA_BASE_URL.replace(/\/$/, '') + '/api/chat', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(this.s.MODEL_TIMEOUT_MS)]),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: request.model,
          stream: false,
          think: false,
          messages: [
            { role: 'system', content: request.systemPrompt },
            { role: 'user', content: request.userPrompt },
          ],
          options: { temperature: request.temperature, num_predict: this.s.MODEL_MAX_TOKENS },
          keep_alive: '5m',
        }),
      })
      if (!r.ok)
        throw new ExecutionError(r.status === 404 ? 'OLLAMA_MODEL_NOT_FOUND' : 'OLLAMA_CHAT_FAILED')
      const data = (await r.json()) as {
        message?: { content?: string }
        done?: boolean
        done_reason?: string
        prompt_eval_count?: number
        eval_count?: number
      }
      const content = data.message?.content
      if (data.done_reason === 'length') throw new ExecutionError('MODEL_OUTPUT_TRUNCATED')
      if (
        data.done !== true ||
        typeof content !== 'string' ||
        !content.trim() ||
        content.length > 200000
      )
        throw new ExecutionError('INVALID_MODEL_OUTPUT')
      if (request.signal.aborted) throw new ExecutionError('CANCELLED')
      if (request.onDelta) await request.onDelta(content)
      return {
        content,
        usage: { inputTokens: data.prompt_eval_count, outputTokens: data.eval_count },
      }
    } catch (e) {
      if (e instanceof ExecutionError) throw e
      throw new ExecutionError(request.signal.aborted ? 'CANCELLED' : 'OLLAMA_UNAVAILABLE')
    }
  }
}
