import { ArrowLeftRight, Database } from 'lucide-react'
import records from '../../../generated/development.json'

export function LearningTable({
  name,
  useByField = {},
}: {
  name: string
  useByField?: Record<string, string>
}) {
  const table = records.tables.find((item) => item.name === name)
  if (!table) return null
  return (
    <div
      className="mt-3 overflow-x-auto rounded-xl border border-border bg-card"
      tabIndex={0}
      aria-label={name + ' 字段表'}
      role="region"
    >
      <table className="min-w-[520px]">
        <caption className="border-b border-border p-3 text-left font-semibold">
          {table.name} · {table.title}
        </caption>
        <thead>
          <tr>
            <th>字段</th>
            <th>类型</th>
            <th>约束</th>
            <th>何时读写</th>
          </tr>
        </thead>
        <tbody>
          {table.fields
            .filter(({ relation }) => !relation)
            .map((field) => {
              const key = table.name + '.' + field.name
              const badges = [
                field.attributes.includes('PRIMARY KEY') && 'PK',
                (field.attributes.includes('UNIQUE') || field.rule.includes('唯一')) && 'UNIQUE',
                records.foreignKeys.some(({ from }) => from === key) && 'FK',
                field.attributes.includes('NOT NULL') && 'NOT NULL',
                field.rule.includes('索引') && !field.rule.includes('唯一') && 'INDEX',
              ].filter(Boolean)
              return (
                <tr key={key}>
                  <td>
                    <code>{field.name}</code>
                  </td>
                  <td>{field.type}</td>
                  <td>
                    <div className="flex flex-wrap gap-1" title={field.rule}>
                      {badges.map((badge) => (
                        <span
                          key={String(badge)}
                          className="whitespace-nowrap rounded border border-border bg-background px-1.5 font-mono text-[11px]"
                        >
                          {badge}
                        </span>
                      ))}
                      {!badges.length && <span>{field.rule || '—'}</span>}
                    </div>
                  </td>
                  <td>{useByField[key] ?? (field.note || '详见实体定义')}</td>
                </tr>
              )
            })}
        </tbody>
      </table>
    </div>
  )
}

export function LearningRelation({ relation }: { relation: (typeof records.foreignKeys)[number] }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
      <Database className="text-primary" size={20} aria-hidden />
      <code>{relation.to}</code>
      <span>PK · 1</span>
      <ArrowLeftRight size={16} aria-label="一对多" />
      <span>N · FK</span>
      <code>{relation.from}</code>
      {relation.onDelete && (
        <span className="text-sm text-muted-foreground">ON DELETE {relation.onDelete}</span>
      )}
    </div>
  )
}
