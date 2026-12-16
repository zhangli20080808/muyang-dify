import { LoaderCircle } from 'lucide-react'
import { Button } from '../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../ui/dialog'
import { Input } from '../../ui/input'
import { NativeSelect } from '../../ui/native-select'
import { type KnowledgeBaseInfo as Base } from '../shared'

type Provider = Base['provider']
type Connection = { id: string; name: string; enabled: boolean }

import type { useKnowledgeList } from './use-knowledge-list'

export function CreateKnowledgeDialog({
  knowledgeList,
}: {
  knowledgeList: ReturnType<typeof useKnowledgeList>
}) {
  const {
    connections,
    busy,
    formError,
    dialog,
    setDialog,
    name,
    setName,
    provider,
    setProvider,
    connection,
    setConnection,
    model,
    setModel,
    dimensions,
    setDimensions,
    createKnowledgeBase,
  } = knowledgeList
  return (
    <Dialog
      open={dialog}
      onOpenChange={(v) => {
        if (!busy) setDialog(v)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>创建知识库</DialogTitle>
          <DialogDescription>
            选择向量化使用的嵌入模型。索引配置创建后不可修改，更换模型需要新建知识库。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={createKnowledgeBase} className="space-y-5">
          <label className="block text-sm">
            知识库名称
            <Input
              autoFocus
              required
              maxLength={60}
              value={name}
              placeholder="例如：产品资料"
              className="mt-2"
              onChange={(inputEvent) => setName(inputEvent.target.value)}
            />
          </label>
          <label className="block text-sm">
            嵌入来源
            <NativeSelect
              aria-label="嵌入来源"
              className="mt-2 w-full"
              value={provider}
              onChange={(inputEvent) => {
                const nextProvider = inputEvent.target.value as Provider
                setProvider(nextProvider)
                setModel(nextProvider === 'ollama' ? 'embeddinggemma' : 'text-embedding-3-small')
                setDimensions(nextProvider === 'ollama' ? 768 : 1536)
              }}
            >
              <option value="ollama">本地 Ollama（无需 Key）</option>
              <option value="openai">云端兼容接口</option>
            </NativeSelect>
          </label>
          {provider === 'ollama' ? (
            <p className="text-xs text-muted-foreground">
              服务端需运行 Ollama 并下载对应模型，地址由 OLLAMA_BASE_URL 配置。
            </p>
          ) : (
            <label className="block text-sm">
              嵌入连接
              <NativeSelect
                aria-label="嵌入连接"
                required
                className="mt-2 w-full"
                value={connection}
                onChange={(inputEvent) => setConnection(inputEvent.target.value)}
              >
                <option value="">请选择</option>
                {connections.map((modelConnection) => (
                  <option key={modelConnection.id} value={modelConnection.id}>
                    {modelConnection.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <label className="block text-sm">
            嵌入模型
            <Input
              required
              maxLength={100}
              value={model}
              className="mt-2"
              onChange={(inputEvent) => setModel(inputEvent.target.value)}
            />
          </label>
          <label className="block text-sm">
            向量维度
            <Input
              type="number"
              min={1}
              max={8192}
              required
              value={dimensions}
              className="mt-2"
              onChange={(inputEvent) => setDimensions(Number(inputEvent.target.value))}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            聊天模型不能代替向量模型；维度必须与模型实际输出一致。
          </p>
          {formError && (
            <p role="alert" className="error">
              {formError}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDialog(false)}
            >
              取消
            </Button>
            <Button disabled={busy || !name.trim() || (provider === 'openai' && !connection)}>
              {busy && <LoaderCircle className="animate-spin" />}
              {busy ? '创建中…' : '创建并上传文档'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
