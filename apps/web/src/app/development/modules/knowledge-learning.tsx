import { ArrowRight, BookOpen, Database } from 'lucide-react'
import records from '../../../generated/development.json'
import { ArticleFrame } from '../reader/record-article'
import { Code, CodeTabs } from '../reader/code-block'
import { KnowledgeApi } from './knowledge-api'
import { LearningTable, LearningRelation } from './learning-database'
import { LearningCallout, LearningSection, RelatedLearning } from './learning-ui'

export const knowledgeChapters = [
  ['architecture', '架构设计'],
  ['implementation', 'NestJS 与 Worker 实现'],
  ['database', '数据库设计'],
  ['api', 'API 设计'],
  ['verify', '动手验证'],
] as const

const operations = [
  {
    id: 'upload',
    title: '接收文档',
    method: 'KnowledgeService.upload',
    note: '校验文件与权限后保存原文，接口返回 202，Worker 在后台处理。',
  },
  {
    id: 'index',
    title: '构建索引',
    method: 'KnowledgeStore.runOnce',
    note: 'Worker 领取任务，切片并写入向量索引，成功后才激活新代次。',
  },
  {
    id: 'search',
    title: '检索切片',
    method: 'KnowledgeStore.search',
    note: '将查询转为向量，按空间和知识库搜索，再从数据库复核有效代次。',
  },
  {
    id: 'answer',
    title: '提供上下文',
    method: 'KnowledgeStore.context',
    note: '将正文、行号与来源交给工作流。生成模型根据提示词和检索正文回答。',
  },
] as const

const tables = records.tables.filter(({ name }) =>
  ['KnowledgeBase', 'KnowledgeDocument', 'KnowledgeChunk'].includes(name),
)
const apis = records.apis.filter(({ path }) => path.includes('/knowledge-bases'))
const openApi = '/openapi/phase-06.json'
const workflows = [
  {
    title: '文档入库',
    steps: [
      '上传 TXT / Markdown',
      'PostgreSQL 原文与任务',
      'Worker 切片',
      '嵌入模型转向量',
      'Qdrant 写索引',
    ],
  },
  {
    title: '检索与回答',
    steps: [
      '输入问题',
      '嵌入模型转向量',
      'Qdrant 找候选',
      'PostgreSQL 复核正文与代次',
      '生成模型回答',
    ],
  },
]

export function KnowledgeLearning() {
  return (
    <>
      <header className="mb-8 rounded-2xl border border-border bg-linear-to-br from-accent/65 to-card p-5 sm:p-7">
        <a href="#module-learning" className="text-sm font-medium text-accent-foreground">
          模块学习
        </a>
        <h1 className="mt-4 flex items-center gap-3 text-3xl font-bold tracking-tight sm:text-4xl">
          <BookOpen size={26} className="text-primary" aria-hidden /> 知识库
        </h1>
        <p className="mt-3 max-w-prose">
          跟着一份文件走过上传、切片、向量检索和工作流问答，区分嵌入模型与生成模型的作用。
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <a
            className="rounded-lg border border-border bg-card px-3 py-2"
            href="#knowledge-learning/database"
          >
            {tables.length} 张数据表
          </a>
          <a
            className="rounded-lg border border-border bg-card px-3 py-2"
            href="#knowledge-learning/api"
          >
            {apis.length} 个接口
          </a>
        </div>
      </header>
      <ArticleFrame openApi={openApi}>
        <LearningSection
          id="knowledge-learning/architecture"
          title={knowledgeChapters[0][1]}
          description="两条链路共用知识库的嵌入配置。"
        >
          <div className="grid gap-3">
            {workflows.map(({ title, steps }) => (
              <div key={title} className="rounded-xl border border-border bg-card p-4">
                <strong>{title}</strong>
                <ol className="mt-3 flex flex-wrap items-center gap-2 !list-none !p-0 text-sm">
                  {steps.map((step, i) => (
                    <li key={step} className="!mt-0 flex items-center gap-2">
                      {i > 0 && (
                        <ArrowRight size={14} aria-hidden className="text-muted-foreground" />
                      )}
                      <span className="rounded-lg bg-muted px-2.5 py-1.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </LearningSection>
        <LearningSection
          id="knowledge-learning/implementation"
          title={knowledgeChapters[1][1]}
          description="按职责阅读从源码生成的四个方法。"
        >
          <ul className="text-sm">
            {operations.map(({ id, title, note }) => (
              <li key={id}>
                <strong>{title}</strong> · {note}
              </li>
            ))}
          </ul>
          <CodeTabs
            label="知识库实现步骤"
            examples={operations.map(({ id, title, method }) => {
              const snippet = records.knowledgeSnippets[method]
              return { id, title, text: snippet.code, label: snippet.path, language: 'ts' }
            })}
          />
        </LearningSection>
        <LearningSection
          id="knowledge-learning/database"
          title={knowledgeChapters[2][1]}
          description="PostgreSQL 保存原文和切片正文，Qdrant 保存向量及检索元数据。"
        >
          {records.foreignKeys
            .filter(({ from }) => tables.some(({ name }) => from.startsWith(name + '.')))
            .map((relation) => (
              <LearningRelation key={relation.from} relation={relation} />
            ))}
          {tables.map(({ name }) => (
            <LearningTable key={name} name={name} />
          ))}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <LearningCallout icon={<Database size={18} />} title="激活新索引">
              入库和重建先写新代次。所有批次成功后更新 activeGeneration，失败则保留旧代次。
            </LearningCallout>
            <LearningCallout icon={<Database size={18} />} title="按有效代次读取">
              切片分页绑定当前代次。重建后使用旧游标会返回 409，应回到第一页。
            </LearningCallout>
          </div>
        </LearningSection>
        <LearningSection
          id="knowledge-learning/api"
          title={knowledgeChapters[3][1]}
          description="接口清单直接读取生成目录。召回测试只返回命中片段，问答由工作流执行。"
        >
          <KnowledgeApi apis={apis} openApi={openApi} />
        </LearningSection>
        <LearningSection
          id="knowledge-learning/verify"
          title={knowledgeChapters[4][1]}
          description="使用示例文档练习，并在每一环检查输出。"
        >
          <ol>
            <li>上传一份 UTF-8 Markdown 文档，写入一条虚构的保修规则，等待状态变成「可检索」。</li>
            <li>查看原文和切片，核对片段正文及原文行号。</li>
            <li>在知识库做召回测试，确认命中片段包含保修规则。</li>
            <li>在已绑定该库的工作流里测试同一个问题，核对答案和来源。</li>
          </ol>
          <Code text="pnpm test:knowledge" language="bash" />
          <div className="text-sm">
            默认集成测试使用真实 PostgreSQL/Qdrant，嵌入和生成使用固定测试响应。
          </div>
        </LearningSection>
        <RelatedLearning
          previous={{ href: '#auth-login', title: '用户登录' }}
          next={{ href: '#knowledge-ui-learning', title: '知识库页面' }}
        />
      </ArticleFrame>
    </>
  )
}
