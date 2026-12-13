import styles from '../records.module.css'

import { Code } from '../reader/code-block'

export function ProgressSection() {
  return (
    <>
      <h2>第一期 · 工程与数据基础</h2>
      <span className={styles.status}>功能与接口已验证 · 浏览器视觉待验</span>
      <div className={styles.rows}>
        <div>
          <strong>cb44208 · 初始化</strong>
          <p>Monorepo、PostgreSQL/Qdrant、迁移、管理员、登录、空间权限和 Worker 心跳。</p>
        </div>
        <div>
          <strong>76f9a70 · 注册闭环</strong>
          <p>注册 → 创建个人空间 → 自动登录 → 注销 → 再次登录。重复邮箱与并发回滚检查通过。</p>
        </div>
        <div>
          <strong>当前更新 · 开发记录网页</strong>
          <p>
            左侧栏目导航，数据库字段目录、已实现接口、首次/日常启动与架构说明。数据库与接口目录由源码生成。
          </p>
        </div>
      </div>
      <h2>阶段目录</h2>
      <ol className={styles.roadmap}>
        <li>第二期：应用管理与工作流编辑。</li>
        <li>第三期：流程执行、分支与调试事件。</li>
        <li>第四期：模型连接与调用。</li>
        <li>第五期：发布版本与开放 API（已实现，验收见第五期记录）。</li>
        <li>第六期：知识库入库、检索与调用；包含参考火山截图的自建功能方案。</li>
      </ol>
      <h2>更新记录的方法</h2>
      <p>
        每期继续保留独立在线页面和仓库记录，网页作为日常阅读入口。修改数据库模型或控制器后，根目录运行
        pnpm dev / pnpm build 会自动刷新数据库和接口目录，也可单独执行：
      </p>
      <Code text="pnpm docs:generate" />
      <p>
        新增表或给已有表加列时，把列写进对应期记录的“本期新增库表”：新表逐列列出，给已有表加的列写在“已有表的结构变更”里，变更以“新增列”开头。生成时会与实体逐列核对，漏写或多写都会报错并指出是哪一列。
      </p>
      <p>
        <a
          href="https://chatgpt.com/space/page_5c58ed5b8f148191a1ea059d368ee4dd"
          target="_blank"
          rel="noreferrer"
        >
          在线项目总览
        </a>{' '}
        ·{' '}
        <a
          href="https://chatgpt.com/space/page_285b0a1f74fc81919db6c1f0b5684393"
          target="_blank"
          rel="noreferrer"
        >
          第一期在线记录
        </a>
      </p>
    </>
  )
}
