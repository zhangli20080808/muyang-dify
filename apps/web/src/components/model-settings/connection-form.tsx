import { Checkbox } from '@/components/ui/choice'
import { Boxes, Check, Sparkles, Terminal } from 'lucide-react'
import { bailianEmbeddings, bailianUrl, isBailian } from '@zhiliu/contracts'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'
import { Card, CardContent } from '../ui/card'
import { FormSelect, SelectItem } from '../ui/form-select'
import type { useModelSettings } from './use-model-settings'

const presets = [
  {
    title: '阿里云百炼',
    detail: '向量嵌入',
    icon: Boxes,
    name: '阿里云百炼 · 向量',
    url: bailianUrl,
    models: bailianEmbeddings.map((item) => item.model).join('\n'),
    protocol: 'chat_completions',
  },
  {
    title: 'OpenAI',
    detail: 'Codex',
    icon: Terminal,
    name: 'OpenAI Codex',
    url: 'https://api.openai.com/v1',
    models: 'gpt-6.1-sol',
    protocol: 'responses',
  },
  {
    title: '智谱 GLM',
    detail: '标准 API',
    icon: Sparkles,
    name: '智谱 GLM',
    url: 'https://open.bigmodel.cn/api/paas/v4',
    models: 'glm-5.3',
    protocol: 'chat_completions',
  },
] as const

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
  const embeddingOnly =
    isBailian(url) &&
    models
      .trim()
      .split(/[\s,]+/)
      .every((model) => bailianEmbeddings.some((item) => item.model === model))
  return (
    <Card>
      <CardContent className="p-6 [&_small]:text-muted-foreground">
        <h2>{editing ? '编辑连接' : '新增连接'}</h2>
        <form id="model-connection-form" onSubmit={save}>
          <fieldset
            disabled={busy}
            className="@container grid min-w-0 gap-5 [&>label:not(.flex)]:grid [&>label:not(.flex)]:gap-2"
          >
            {!editing && (
              <div
                role="group"
                aria-label="服务商预设"
                className="grid grid-cols-1 gap-2 @sm:grid-cols-3"
              >
                {presets.map(({ icon: Icon, ...preset }) => (
                  <Button
                    variant="ghost"
                    size="auto"
                    key={preset.url}
                    type="button"
                    aria-pressed={url === preset.url}
                    className="relative flex min-w-0 justify-start items-center gap-2.5 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:bg-primary/5 @sm:flex-col @sm:items-start @2xl:flex-row @2xl:items-center"
                    onClick={() => {
                      if (url !== preset.url) setKey('')
                      setName(preset.name)
                      setUrl(preset.url)
                      setModels(preset.models)
                      setProtocol(preset.protocol)
                      setThinking(false)
                      setToken('max_tokens')
                      toast.info('已填入' + preset.title + '预设，请确认密钥并保存')
                    }}
                  >
                    <Icon aria-hidden className="size-5 shrink-0 text-primary" />
                    <span className="grid gap-0.5">
                      <span className="text-sm font-medium">{preset.title}</span>
                      <span className="text-xs text-muted-foreground">{preset.detail}</span>
                    </span>
                    {url === preset.url && (
                      <Check aria-hidden className="absolute right-2 top-2 size-4 text-primary" />
                    )}
                  </Button>
                ))}
              </div>
            )}
            {url.includes('open.bigmodel.cn') && (
              <p className="text-sm text-muted-foreground">
                GLM-5.3 不支持关闭思考，请不要勾选“发送禁用思考参数”。本项目的业务工作流使用智谱标准
                API。Lite / Pro Coding
                包月额度用于官方支持的编程工具，不能抵扣这里的业务调用；请填写标准 API
                页面创建的完整密钥。
              </p>
            )}
            {embeddingOnly ? (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                向量嵌入 · 北京地域 · /embeddings
              </p>
            ) : (
              <label>
                调用协议
                <FormSelect
                  value={protocol}
                  onValueChange={(nextValue) => setProtocol(nextValue as typeof protocol)}
                >
                  <SelectItem value="chat_completions">Chat Completions</SelectItem>
                  <SelectItem value="responses">Responses（OpenAI / Codex）</SelectItem>
                </FormSelect>
              </label>
            )}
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
              <small>仅支持服务端允许域名的 HTTPS 地址。</small>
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
            {!embeddingOnly && protocol === 'chat_completions' && (
              <>
                <label>
                  输出 Token 参数
                  <FormSelect
                    className="mt-2"
                    value={token}
                    onValueChange={(nextValue) => setToken(nextValue)}
                  >
                    <SelectItem value="max_tokens">max_tokens</SelectItem>
                    <SelectItem value="max_completion_tokens">max_completion_tokens</SelectItem>
                  </FormSelect>
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={thinking} onChange={(e) => setThinking(e.target.checked)} />
                  发送禁用思考参数（仅适用于支持关闭思考的模型）
                </label>
              </>
            )}
            {!embeddingOnly && protocol === 'responses' && (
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
