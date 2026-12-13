import { toast } from 'sonner'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { Card, CardContent } from '../ui/card'
import { NativeSelect } from '../ui/native-select'
import type { useModelSettings } from './use-model-settings'

export function ConnectionForm({ settings }: { settings: ReturnType<typeof useModelSettings> }) {
  const {
    editing,
    save,
    busy,
    pending,
    setName,
    setUrl,
    setProtocol,
    setModels,
    setThinking,
    url,
    protocol,
    name,
    key,
    setKey,
    models,
    token,
    setToken,
    thinking,
    edit,
  } = settings
  return (
    <Card>
      <CardContent className="p-6">
        <h2>{editing ? '编辑连接' : '新增连接'}</h2>
        <form id="model-connection-form" onSubmit={save}>
          <fieldset disabled={busy} className="grid min-w-0 gap-5">
            {!editing && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setName('OpenAI Codex')
                  setUrl('https://api.openai.com/v1')
                  setProtocol('responses')
                  setModels('gpt-6.1-sol')
                  setThinking(false)
                  toast.info('已填入 OpenAI 预设，请填写密钥并保存')
                }}
              >
                使用 OpenAI / Codex 预设
              </Button>
            )}
            {!editing && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setName('智谱 GLM')
                  setUrl('https://open.bigmodel.cn/api/paas/v4')
                  setProtocol('chat_completions')
                  setModels('glm-5.3')
                  setToken('max_tokens')
                  setThinking(false)
                  toast.info('已填入智谱通用 API 预设，请填写完整密钥并保存')
                }}
              >
                使用智谱标准 API 预设
              </Button>
            )}
            {url.includes('open.bigmodel.cn') && (
              <p className="text-sm text-muted-foreground">
                GLM-5.3 不支持关闭思考，请不要勾选“发送禁用思考参数”。本项目的业务工作流使用智谱标准
                API。Lite / Pro Coding
                包月额度用于官方支持的编程工具，不能抵扣这里的业务调用；请填写标准 API
                页面创建的完整密钥。
              </p>
            )}
            <label>
              调用协议
              <NativeSelect
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as typeof protocol)}
              >
                <option value="chat_completions">Chat Completions</option>
                <option value="responses">Responses（OpenAI / Codex）</option>
              </NativeSelect>
            </label>
            <label>
              连接名称
              <Input
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Base URL
              <Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
              <small>
                仅支持服务端允许域名的 HTTPS 地址。默认允许 api.deepseek.com、api.openai.com。
              </small>
            </label>
            <label>
              {editing ? '替换密钥（留空保留原值）' : 'API Key'}
              <Input
                type="password"
                required={!editing}
                autoComplete="new-password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </label>
            <label>
              模型标识（每行一个或逗号分隔）
              <Textarea required value={models} onChange={(e) => setModels(e.target.value)} />
            </label>
            {protocol === 'chat_completions' && (
              <>
                <label>
                  输出 Token 参数
                  <NativeSelect
                    className="ml-3"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  >
                    <option>max_tokens</option>
                    <option>max_completion_tokens</option>
                  </NativeSelect>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={thinking}
                    onChange={(e) => setThinking(e.target.checked)}
                  />
                  发送禁用思考参数（仅适用于支持关闭思考的模型）
                </label>
              </>
            )}
            {protocol === 'responses' && (
              <small>
                使用 max_output_tokens；不发送 Temperature 或 DeepSeek Thinking
                参数。模型可用性以真实连接测试为准。
              </small>
            )}
            <small>
              测试连接会发起一次真实模型请求，可能产生少量费用；不将返回文本保存为业务记录。
            </small>
            <div className="flex gap-3">
              <Button disabled={busy} aria-busy={pending === 'save'}>
                {pending === 'save' ? '保存中…' : '保存连接'}
              </Button>
              {editing && (
                <Button type="button" variant="outline" onClick={() => edit(null)}>
                  取消编辑
                </Button>
              )}
            </div>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  )
}
