import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { FormSelect, SelectItem } from '../../../ui/form-select'
import { type WorkflowNode } from '@zhiliu/workflow-schema'
import { field } from './fields'

export function HttpFields({
  node,
  change,
}: {
  node: Extract<WorkflowNode, { kind: 'http' }>
  change: (node: WorkflowNode) => void
}) {
  return (
    <>
      {field('URL（本期不发送请求）', node.config.url, (url) =>
        change({ ...node, config: { ...node.config, url } }),
      )}
      <label>
        方法
        <FormSelect
          value={node.config.method}
          onValueChange={(nextValue) =>
            change({
              ...node,
              config: { ...node.config, method: nextValue as typeof node.config.method },
            })
          }
        >
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((v) => (
            <SelectItem key={v} value={v}>
              {v}
            </SelectItem>
          ))}
        </FormSelect>
      </label>
      <h3>请求头</h3>
      {Object.entries(node.config.headers).map(([key, value], i) => (
        <div className="field-row" key={i}>
          <Input
            aria-label="请求头名称"
            value={key}
            onChange={(e) => {
              const entries = Object.entries(node.config.headers)
              entries[i] = [e.target.value, value]
              change({
                ...node,
                config: { ...node.config, headers: Object.fromEntries(entries) },
              })
            }}
          />
          <Input
            aria-label="请求头值"
            value={value}
            onChange={(e) =>
              change({
                ...node,
                config: {
                  ...node.config,
                  headers: { ...node.config.headers, [key]: e.target.value },
                },
              })
            }
          />
          <Button
            variant="outline"
            className="quiet"
            onClick={() => {
              const headers = { ...node.config.headers }
              delete headers[key]
              change({ ...node, config: { ...node.config, headers } })
            }}
          >
            删除
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        className="quiet"
        onClick={() =>
          change({
            ...node,
            config: {
              ...node.config,
              headers: {
                ...node.config.headers,
                ['Header-' + Object.keys(node.config.headers).length]: '',
              },
            },
          })
        }
      >
        ＋ 请求头
      </Button>
      {field(
        '请求体',
        node.config.body,
        (body) => change({ ...node, config: { ...node.config, body } }),
        true,
      )}
      <small>请勿在流程中填写模型密钥或敏感凭据。</small>
    </>
  )
}
