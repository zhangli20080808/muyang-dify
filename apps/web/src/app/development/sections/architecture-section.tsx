import records from '../../../generated/development.json'
import styles from '../records.module.css'

import { Code } from '../reader/code-block'

export function ArchitectureSection() {
  return (
    <>
      <h2>Monorepo 分工</h2>
      <div className={styles.tableWrap}>
        <table>
          <thead>
            <tr>
              <th>目录</th>
              <th>职责</th>
              <th>当前状态</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['apps/web', '页面、登录注册、工作台、开发记录', '已实现基础页面'],
              [
                'apps/api',
                '统一业务接口、JWT 认证与权限检查',
                `${records.apis.length} 个已编写端点，迁移执行情况以本机数据库为准`,
              ],
              [
                'apps/worker',
                '独立后台进程：心跳、执行排队中的工作流、文档入库与清理',
                '三期起执行运行，六期起处理文档',
              ],
              ['packages/database', '唯一数据库模型、迁移和初始化', '已实现'],
              ['packages/security', '密码摘要、令牌随机值与摘要', '已实现'],
              ['packages/config', '服务端环境变量校验', '已实现'],
              ['packages/contracts', '前后端共享类型', '已实现基础类型'],
              ['packages/workflow-schema', '工作流协议定义与校验', '已实现'],
              ['packages/workflow-engine', '按流程定义逐个节点执行并产出事件', '已实现'],
              ['packages/model-providers', '密钥加解密、出站地址白名单、模型与嵌入调用适配', '已实现'],
              ['packages/knowledge', '文档切分、入库任务与向量检索', '已实现'],
            ].map((x) => (
              <tr key={x[0]}>
                {x.map((c, i) => (
                  <td key={i}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>请求和数据流</h2>
      <Code
        text={
          '浏览器 → Web 同源代理 → NestJS API → PostgreSQL\n                              ↘ 模型服务（密钥从数据库解密后使用）\n\n后台 Worker：每 5 秒一轮\n  → 更新 WorkerHeartbeat\n  → 领取并执行排队中的 WorkflowRun（需要时调用模型、检索知识库）\n  → 领取待入库的 KnowledgeDocument：切片 → 嵌入 → 写入 Qdrant\n\nQdrant：只保存切片向量；原文、切片正文、权限和状态都在 PostgreSQL'
        }
      />
      <p>
        数据库使用独立持久化卷。前端不能直接访问数据库或签名密钥；请求通过 Authorization 携带
        JWT，数据库只存令牌摘要，注销后立即撤销。
      </p>
      <h2>后续扩展</h2>
      <p>
        工作流协议、执行引擎、模型接入、本地知识库、任务队列与版本发布已接入；知识库的原文与切片查看已实现。独立问答与检索调试的后续方案见第六期记录，规划不计入已完成能力。
      </p>
    </>
  )
}
