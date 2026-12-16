import records from '../../../generated/development.json'
import styles from '../records.module.css'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { FormSelect, SelectItem } from '../../../components/ui/form-select'

import { Code } from '../reader/code-block'

const phaseName = (phase: number | null) =>
  records.tablePhases.find((p) => p.number === phase)?.label ?? ''
const names = (list: string[]) =>
  list.map((name, index) => (
    <span key={name}>
      {index > 0 && '、'}
      <code>{name}</code>
    </span>
  ))

export function DatabaseSection({
  search,
  setSearch,
  tablePhase,
  setTablePhase,
  expanded,
  setExpanded,
}: {
  search: string
  setSearch: (value: string) => void
  tablePhase: string
  setTablePhase: (value: string) => void
  expanded: string
  setExpanded: (value: string) => void
}) {
  const tableList = records.tables.filter(
    (t) =>
      (tablePhase === 'all' || String(t.phase) === tablePhase) &&
      (t.name + t.title + t.description).toLowerCase().includes(search.toLowerCase()),
  )
  const selected = records.tablePhases.find((p) => String(p.number) === tablePhase)
  const alteredTables = records.tables.filter((t) => selected?.altered.includes(t.name))
  const foreignKeys = records.foreignKeys
    .map((f) => `${f.to} ← ${f.from}${f.onDelete ? `（${f.onDelete}）` : ''}`)
    .join('\n')

  return (
    <>
      <div className={styles.notice}>
        这里列的是当前 TypeORM 实体对应的业务表，不包含 PostgreSQL
        系统表。字段说明来自各期记录的“本期新增库表”，每次生成时与{' '}
        <code>{records.schemaSource}</code>{' '}
        里的实体逐列核对，漏写或多写都会报错；这里不读取数据库中的业务数据。
      </div>
      <h2>连接与存储分工</h2>
      <div className={styles.tableWrap}>
        <table>
          <thead>
            <tr>
              <th>服务</th>
              <th>地址</th>
              <th>用途</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>PostgreSQL / zhiliu</td>
              <td>
                <code>127.0.0.1:55432</code>
              </td>
              <td>用户 zhiliu；默认 schema 为 public；密码查看本机 .env 中 POSTGRES_PASSWORD</td>
            </tr>
            <tr>
              <td>Qdrant</td>
              <td>
                <a href="http://127.0.0.1:56333/dashboard" target="_blank" rel="noreferrer">
                  打开控制台
                </a>
              </td>
              <td>只保存知识库切片的向量。API Key 查看 .env 中 QDRANT_API_KEY。</td>
            </tr>
          </tbody>
        </table>
      </div>
      <Code text="jdbc:postgresql://127.0.0.1:55432/zhiliu" />
      <h2>各期新增一览</h2>
      <p>
        当前共 {records.tables.length}{' '}
        张业务表。每期只做增量：下表列出该期新建的表，以及该期给更早的表加的列。
      </p>
      <div className={styles.tableWrap}>
        <table>
          <thead>
            <tr>
              <th>期</th>
              <th>本期新增的表</th>
              <th>给已有表加列</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {records.tablePhases.map((phase) => (
              <tr key={phase.number}>
                <td>{phase.label}</td>
                <td>{names(phase.tables)}</td>
                <td>{phase.altered.length ? names(phase.altered) : '无'}</td>
                <td>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTablePhase(String(phase.number))}
                  >
                    只看{phase.label}的表
                  </Button>{' '}
                  <a href={'#phase' + phase.number}>本期记录</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>业务表与字段</h2>
      <Input
        className={styles.search}
        aria-label="搜索数据库表"
        placeholder="搜索表名或用途，例如 User、会话"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <label>
        按新增阶段查看{' '}
        <FormSelect
          aria-label="按新增阶段筛选表"
          value={tablePhase}
          onValueChange={(nextValue) => setTablePhase(nextValue)}
        >
          <SelectItem value="all">全部阶段</SelectItem>
          {records.tablePhases.map((phase) => (
            <SelectItem key={phase.number} value={String(phase.number)}>
              {phase.label}（新增 {phase.tables.length} 张
              {phase.altered.length ? `，给 ${phase.altered.length} 张加列` : ''}）
            </SelectItem>
          ))}
        </FormSelect>
      </label>
      {selected && alteredTables.length > 0 && (
        <p>
          {selected.label}还给更早的表加了列：
          {alteredTables.map((t) => (
            <span key={t.name}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setTablePhase('all')
                  setExpanded(t.name)
                }}
              >
                {t.name}
              </Button>
            </span>
          ))}
          展开后带“加列”标记的就是本期新增的列。
        </p>
      )}
      {tableList.map((t) => (
        <section key={t.name} className={styles.entity} id={'database/table-' + t.name}>
          <Button
            variant="ghost"
            className={styles.entityHeading}
            onClick={() => setExpanded(expanded === t.name ? '' : t.name)}
            aria-expanded={expanded === t.name}
          >
            <span>
              <code>{t.name}</code>
              <strong>{t.title}</strong>
              <span className={styles.badge}>{t.phaseLabel}新增</span>
            </span>
            <span>{expanded === t.name ? '收起字段' : '查看字段'}</span>
          </Button>
          <p>{t.description}</p>
          {expanded === t.name && (
            <>
              <div className={styles.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>字段</th>
                      <th>类型</th>
                      <th>说明</th>
                      <th>约束 / 关联</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.fields.map((f) => (
                      <tr key={f.name} id={'database/field-' + t.name + '.' + f.name}>
                        <td>
                          <code>{f.name}</code>
                          {f.change && ` · ${phaseName(f.phase)}加列`}
                        </td>
                        <td>{f.relation ? `${f.type} → ${f.target}` : f.type}</td>
                        <td>{f.note || '—'}</td>
                        <td>
                          <code>{f.attributes}</code>
                          {f.rule ? ` · ${f.rule}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {t.constraints.length > 0 && (
                <p>
                  表级约束：<code>{t.constraints.join('；')}</code>
                </p>
              )}
              {t.alterations.length > 0 && (
                <p>
                  本表的后续改动：
                  {t.alterations.map((c, index) => (
                    <span key={c.column}>
                      {index > 0 && '；'}
                      {phaseName(c.phase)} {c.change}（<code>{c.column}</code>）
                    </span>
                  ))}
                </p>
              )}
            </>
          )}
        </section>
      ))}
      {!tableList.length && <p role="status">没有匹配的业务表。</p>}
      <p>
        标“关联属性”的行由 ORM 提供，例如 sessions 和 memberships，不是数据库中实际存储的列。
        <code>typeorm_migrations</code> 是当前迁移记录表；旧数据库可能保留历史{' '}
        <code>_prisma_migrations</code> 表，均不属于业务模型。
      </p>
      <h2>外键关系（共 {records.foreignKeys.length} 个）</h2>
      <p>
        读法：左边被右边引用。括号里是删除左边那一行时的行为：CASCADE
        表示右边引用它的行跟着删除；RESTRICT
        表示只要还有引用就不允许删除；没有括号表示数据库未指定，仍有引用时删除会报错。
      </p>
      <Code text={foreignKeys} />
      <h2>知识库数据存在哪里</h2>
      <p>
        上传的 TXT/Markdown 不以文件形式落盘。原文存 <code>KnowledgeDocument.source</code>
        ，切片正文和行号存 <code>KnowledgeChunk</code>，都在 PostgreSQL；每个切片的向量存在
        Qdrant（每个知识库一个集合），只带空间、知识库、文档和代次四个标识，不存正文。逐列说明和入库、检索步骤见{' '}
        <a href="#phase6">第六期记录</a>。
      </p>
    </>
  )
}
