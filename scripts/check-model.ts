import { config } from '../packages/config/src/index'
import { OpenAICompatibleGateway } from '../packages/workflow-engine/src/index'
async function main() {
  const settings = config(),
    model = settings.MODEL_IDS.split(',')
      .map((s) => s.trim())
      .find(Boolean)
  if (!settings.MODEL_API_KEY || !model) {
    console.error(
      '模型尚未配置：请在本机 .env 设置 MODEL_API_KEY 和 MODEL_IDS；不要将密钥写入代码或聊天。',
    )
    process.exitCode = 2
    return
  }
  const gateway = new OpenAICompatibleGateway({
    baseUrl: settings.MODEL_BASE_URL,
    apiKey: settings.MODEL_API_KEY,
    models: [model],
    timeoutMs: settings.MODEL_TIMEOUT_MS,
    maxTokens: 16,
    tokenParameter: settings.MODEL_TOKEN_PARAMETER,
    disableThinking: settings.MODEL_DISABLE_THINKING === 'true',
  })
  const result = await gateway.generate({
    model,
    systemPrompt: 'Reply only OK.',
    userPrompt: 'Connectivity check.',
    temperature: 0,
    signal: AbortSignal.timeout(settings.MODEL_TIMEOUT_MS),
  })
  console.log('真实模型连通检查成功；已收到文本响应。Token 用量：', result.usage ?? '服务端未返回')
}
main().catch((error) => {
  console.error('模型检查失败：', error?.code ?? 'MODEL_UNAVAILABLE')
  process.exitCode = 1
})
