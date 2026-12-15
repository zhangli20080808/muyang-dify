import openapi from '../../../../public/openapi/all.json'
import records from '../../../generated/development.json'
import { ArticleFrame } from '../reader/record-article'
import { Code, CodeTabs } from '../reader/code-block'
import { FeatureExample } from './feature-example'
import { EndpointCard } from './learning-api'
import { LearningRelation, LearningTable } from './learning-database'
import { LearningSection, OpenApiDownload, RelatedLearning } from './learning-ui'

export const features = {
  'learning-notes': {
    title: '学习进度与笔记',
    summary: '按当前登录账号保存进度、检索章节笔记。',
    tables: ['LearningNote', 'LearningProgress'],
    paths: ['/learning/'],
    tests: 'pnpm test:publications',
    phase: '01',
  },
  apps: {
    title: '应用管理',
    summary: '创建应用并管理其所属空间。',
    tables: ['App'],
    paths: ['/apps'],
    tests: 'pnpm test:api',
    phase: '02',
  },
  workflows: {
    title: '工作流草稿',
    summary: '读取、校验和保存版本化的流程定义。',
    tables: ['WorkflowDraft'],
    paths: ['/workflow/'],
    tests: 'pnpm test:workflows',
    phase: '02',
  },
  runs: {
    title: '工作流执行',
    summary: '提交运行并观察 Worker 执行状态和事件。',
    tables: ['WorkflowRun', 'WorkflowNodeRun', 'WorkflowRunEvent'],
    paths: ['/runs', '/models'],
    tests: 'pnpm test:execution',
    phase: '03',
  },
  models: {
    title: '模型服务',
    summary: '配置空间内的模型连接并验证可用性。',
    tables: ['ModelConnection'],
    paths: ['/model-connections'],
    tests: 'pnpm test:models',
    phase: '04',
  },
  publications: {
    title: '发布与业务调用',
    summary: '发布不可变版本并使用应用密钥调用。',
    tables: ['WorkflowRelease', 'AppApiKey'],
    paths: ['/published', '/api-keys', '/invoke/'],
    tests: 'pnpm test:publications',
    phase: '05',
  },
  workspaces: {
    title: '工作空间',
    summary: '查看成员所属空间并约束资源访问。',
    tables: ['Workspace', 'WorkspaceMember'],
    paths: ['/workspaces'],
    tests: 'pnpm test:api',
    phase: '01',
  },
  health: {
    title: '健康检查',
    summary: '检查 API 存活状态与依赖就绪情况。',
    tables: ['WorkerHeartbeat'],
    paths: ['/health/'],
    tests: 'pnpm test:integration',
    phase: '01',
  },
} as const
export type FeatureName = keyof typeof features
export const featureChapters = [
  ['architecture', '架构设计'],
  ['implementation', 'NestJS 实现'],
  ['database', '数据库设计'],
  ['api', 'API 设计'],
  ['verify', '动手验证'],
] as const

const methodKeys: Record<FeatureName, readonly (keyof typeof records.featureSnippets)[]> = {
  'learning-notes': ['StudyService.mark', 'StudyService.all'],
  apps: ['AppsService.access', 'AppsService.create'],
  workflows: ['WorkflowsService.get', 'WorkflowsService.save'],
  runs: ['RunsService.create', 'RunsService.enqueue'],
  models: ['ModelsService.create', 'ModelsService.test'],
  publications: ['PublicationsService.publish', 'PublicationsService.createKey'],
  workspaces: ['WorkspacesService.list', 'WorkspacesService.findOne'],
  health: ['HealthService.ready'],
}
export function FeatureLearning({ name }: { name: FeatureName }) {
  const feature = features[name]
  const source = records.featureLearning[name]
  const body = (heading: string) =>
    source
      .split('## ' + heading + '\n')[1]
      ?.split('\n## ')[0]
      ?.trim() ?? ''
  const apis = records.apis.filter((api) => {
    if (name === 'apps') return /\/apps(?:\/:[^/]+(?:\/restore)?)?$/.test(api.path)
    if (name === 'workspaces') return /\/workspaces(?:\/:[^/]+)?$/.test(api.path)
    if (name === 'runs')
      return (
        !api.path.includes('/published') &&
        !api.path.includes('/invoke/') &&
        feature.paths.some((path) => api.path.includes(path))
      )
    return feature.paths.some((path) => api.path.includes(path))
  })
  const relation = records.foreignKeys.filter(({ from }) =>
    feature.tables.some((table) => from.startsWith(table + '.')),
  )
  return (
    <>
      <header className="mb-8 rounded-2xl border border-border bg-linear-to-br from-accent/65 to-card p-5 sm:p-7">
        <a href="#module-learning" className="text-sm font-medium text-accent-foreground">
          模块学习
        </a>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{feature.title}</h1>
        <p className="mt-3">{feature.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <a
            className="rounded-lg border border-border bg-card px-3 py-2"
            href={'#' + name + '-learning/database'}
          >
            {feature.tables.length} 张相关表
          </a>
          <a
            className="rounded-lg border border-border bg-card px-3 py-2"
            href={'#' + name + '-learning/api'}
          >
            {apis.length} 个接口
          </a>
        </div>
      </header>
      <ArticleFrame openApi={'/openapi/phase-' + feature.phase + '.json'}>
        <LearningSection
          id={name + '-learning/architecture'}
          title="架构设计"
          description={feature.summary}
        >
          <Code
            text={body('架构设计').split('```text')[1]?.split('```')[0]?.trim() ?? ''}
            language="text"
            label="业务调用链"
          />
        </LearningSection>
        <LearningSection
          id={name + '-learning/implementation'}
          title="NestJS 实现"
          description="从模块入口跟踪请求与业务处理。"
        >
          <p>{body('NestJS 实现')}</p>
          <CodeTabs
            label="源码步骤"
            examples={methodKeys[name].map((key) => ({
              id: key,
              title: key,
              text: records.featureSnippets[key].code,
              label: records.featureSnippets[key].path,
              language: 'ts',
            }))}
          />
          <p>
            <code>apps/api/src/{name}</code>
          </p>
        </LearningSection>
        <LearningSection
          id={name + '-learning/database'}
          title="数据库设计"
          description="字段和关系来自生成的实体目录。"
        >
          {relation.map((item) => (
            <LearningRelation key={item.from} relation={item} />
          ))}
          {feature.tables.map((table) => (
            <LearningTable key={table} name={table} />
          ))}
        </LearningSection>
        <LearningSection
          id={name + '-learning/api'}
          title="API 设计"
          description="接口权限来自生成目录，请求模板与响应结构从 OpenAPI 生成。示意值需要按实际业务替换。"
        >
          <div className="grid gap-4">
            {apis.map((api) => (
              <EndpointCard
                key={api.method + api.path}
                api={api}
                status={Number(
                  Object.keys(
                    (openapi.paths as Record<string, Record<string, { responses: object }>>)[
                      api.openapiPath
                    ]?.[api.method.toLowerCase()]?.responses ?? {},
                  ).find((code) => /^2\d\d$/.test(code)) ?? 200,
                )}
              >
                <dl className="grid gap-2 text-sm">
                  <dt className="font-semibold">请求</dt>
                  <dd>{api.request}</dd>
                  <dt className="font-semibold">响应</dt>
                  <dd>{api.response}</dd>
                </dl>
                <FeatureExample method={api.method} path={api.openapiPath} auth={api.auth} />
              </EndpointCard>
            ))}
          </div>
          <div className="mt-4">
            <OpenApiDownload href={'/openapi/phase-' + feature.phase + '.json'} />
          </div>
        </LearningSection>
        <LearningSection
          id={name + '-learning/verify'}
          title="动手验证"
          description="在仓库根目录运行对应测试。"
        >
          <Code text={feature.tests} language="bash" />
          <p>集成测试的依赖与覆盖范围以测试源码和当次输出为准。</p>
        </LearningSection>
        <RelatedLearning previous={{ href: '#module-learning', title: '学习索引' }} />
      </ArticleFrame>
    </>
  )
}
