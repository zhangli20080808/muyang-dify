import records from '../../../generated/development.json'
import styles from '../records.module.css'
import { Button } from '../../../components/ui/button'

export function OverviewSection({ select }: { select: (id: string) => void }) {
  return (
    <>
      <div className={styles.notice}>
        <strong>当前已实现：账号与空间、工作流应用、可视化编辑、真实模型运行。</strong>
        <p>工作流支持保存、调试和版本发布。已发布版本可供成员使用，也可通过 API Key 调用。</p>
      </div>
      <div className={styles.summary}>
        <Button variant="ghost" onClick={() => select('database')}>
          <span>已实现业务表</span>
          <strong>{records.tables.length}</strong>
          <small>查看字段、主键与关联</small>
        </Button>
        <Button variant="ghost" onClick={() => select('api')}>
          <span>已实现 API</span>
          <strong>{records.apis.length}</strong>
          <small>查看请求、认证与返回值</small>
        </Button>
        <Button variant="ghost" onClick={() => select('startup')}>
          <span>本地启动</span>
          <strong>1 条命令</strong>
          <small>首次初始化后日常启动</small>
        </Button>
      </div>
      <h2>先了解这三个部分</h2>
      <div className={styles.rows}>
        <div>
          <strong>PostgreSQL</strong>
          <p>
            关系型数据库使用 PostgreSQL，业务库为 zhiliu。TypeORM 是 API/Worker 访问 PostgreSQL 的
            ORM，不是数据库；实际数据保存在 PostgreSQL 持久化卷中。
          </p>
        </div>
        <div>
          <strong>Qdrant</strong>
          <p>向量数据库，已用于本地知识库索引；查询先按空间和知识库过滤，再复核文档有效代次。</p>
        </div>
        <div>
          <strong>原始文件存储</strong>
          <p>
            当前支持 TXT/Markdown 上传，原文保存在 PostgreSQL；对象存储和更多文件格式仍为后续扩展。
          </p>
        </div>
      </div>
      <h2>阅读顺序</h2>
      <p>
        第一次接手项目，先阅读“本地启动”，再看“数据库与表”和“API
        接口”；需要理解模块职责时查看“架构设计”。
      </p>
    </>
  )
}
