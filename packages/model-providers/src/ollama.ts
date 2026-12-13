import { ExecutionError } from '@zhiliu/workflow-engine'
// Endpoint is deployment configuration, never supplied by API callers.
export async function embedOllama(
  baseUrl: string,
  model: string,
  texts: string[],
  dimensions: number,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<number[][]> {
  const url = new URL(baseUrl)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new ExecutionError('INVALID_OLLAMA_ENDPOINT')
  let response: Response
  try {
    response = await fetcher(new URL('api/embed', url.toString().replace(/\/?$/, '/')), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])]),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: texts, truncate: false, keep_alive: '5m' }),
    })
  } catch {
    throw new ExecutionError(signal?.aborted ? 'CANCELLED' : 'OLLAMA_UNAVAILABLE')
  }
  if (!response.ok)
    throw new ExecutionError(
      response.status === 404 ? 'OLLAMA_MODEL_NOT_FOUND' : 'OLLAMA_EMBEDDING_FAILED',
    )
  const result = (await response.json()) as { embeddings?: number[][] }
  if (
    !Array.isArray(result.embeddings) ||
    result.embeddings.length !== texts.length ||
    result.embeddings.some(
      (v) =>
        !Array.isArray(v) ||
        v.length !== dimensions ||
        v.some((n) => !Number.isFinite(n)) ||
        !v.some((n) => n !== 0),
    )
  )
    throw new ExecutionError('INVALID_EMBEDDING_DIMENSIONS')
  return result.embeddings
}
