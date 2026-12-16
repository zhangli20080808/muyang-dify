import { useRef, useState, type FormEvent } from 'react'
import { FileText, LoaderCircle, Upload, X } from 'lucide-react'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'

type DocumentUploadProps = {
  isBusy: boolean
  isUploading: boolean
  onUpload: (documentFile: File) => Promise<boolean | undefined>
}

export function DocumentUpload({ isBusy, isUploading, onUpload }: DocumentUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)

  function handleClearFile() {
    if (fileInputRef.current) fileInputRef.current.value = ''
    setSelectedFile(null)
  }

  async function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    if (isBusy || !selectedFile) return
    // 上传失败时保留选择，用户可以直接重试。
    if (await onUpload(selectedFile)) handleClearFile()
  }

  return (
    <form className="flex flex-col gap-3 sm:flex-row sm:items-center" onSubmit={handleSubmit}>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-dashed border-input bg-muted/30 px-3 py-2 transition-colors focus-within:border-primary hover:border-primary/60">
        <label className="relative flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-not-allowed">
          <Input
            ref={fileInputRef}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label="选择文档文件"
            type="file"
            accept=".txt,.md,.markdown"
            required
            disabled={isBusy}
            onChange={(fileEvent) => setSelectedFile(fileEvent.currentTarget.files?.[0] ?? null)}
          />
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            {selectedFile ? <FileText aria-hidden size={18} /> : <Upload aria-hidden size={18} />}
          </span>
          <span className="grid min-w-0 gap-1 text-sm" aria-live="polite">
            <span className="truncate font-medium" title={selectedFile?.name}>
              {selectedFile?.name ?? '选择文档'}
            </span>
            <span className="text-xs text-muted-foreground">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KiB · 点击更换`
                : 'TXT 或 Markdown · 最大 256 KiB'}
            </span>
          </span>
        </label>
        {selectedFile && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="清除已选文档"
            disabled={isBusy}
            onClick={handleClearFile}
          >
            <X />
          </Button>
        )}
      </div>
      <Button type="submit" disabled={isBusy || !selectedFile}>
        {isUploading && <LoaderCircle className="animate-spin" />}
        {isUploading ? '上传中…' : '上传文档'}
      </Button>
    </form>
  )
}
