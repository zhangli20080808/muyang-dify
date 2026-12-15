# TypeORM 学习笔记（自学项目版）

> 结论：本项目继续用 TypeORM，不必换回 Prisma。已经在实体、迁移、查询上深度绑定，换回去要全部重写，收益只有"类型自动生成"一项。

## 一、先摆正优先级

ORM 只占数据库能力的 20%。真正决定数据层质量的是：索引怎么建、事务边界在哪、N+1 怎么产生、JOIN 与子查询怎么写、迁移能否回滚。这些两个 ORM 都一样要面对。

学习顺序：**SQL → 表设计 → 再用 ORM 包装**，而不是先啃 ORM 的 API。

## 二、TypeORM 只需掌握 4 个概念

| 概念 | 作用 | 本项目位置 |
| --- | --- | --- |
| Entity | 一个类对应一张表，装饰器声明列与关系 | `packages/database/src/entities.ts` |
| Repository | `getRepository(App).find(...)` 等简单查询 | 各 Service |
| QueryBuilder | 复杂条件、JOIN、排序、游标分页 | `apps/api/src/apps/apps.service.ts` |
| Migration | 改表结构的唯一正确方式 | `packages/database/src/migrations/` |

`relations`、`cascade`、`eager` 都属细节，用到再查。

## 三、最快的上手练习：同一需求写三遍

需求：查 `workspace_default` 下未归档的应用，按更新时间倒序，取 20 条。

```sql
-- ① 先写纯 SQL，确认自己懂业务
SELECT id, name, updated_at FROM "App"
WHERE "workspaceId" = 'workspace_default' AND "archivedAt" IS NULL
ORDER BY "updatedAt" DESC, id DESC LIMIT 20;
```

```ts
// ② Repository API：最简场景
await repo.find({
  where: { workspaceId: 'workspace_default', archivedAt: IsNull() },
  order: { updatedAt: 'DESC', id: 'DESC' },
  take: 20,
})
```

```ts
// ③ QueryBuilder：复杂场景，本项目的主要写法
await repo.createQueryBuilder('app')
  .where('app.workspaceId = :ws', { ws: 'workspace_default' })
  .andWhere('app.archivedAt IS NULL')
  .orderBy('app.updatedAt', 'DESC')
  .addOrderBy('app.id', 'DESC')
  .take(20)
  .getMany()
```

三遍写完，对"何时用 find、何时必须上 QueryBuilder"会有直觉。

## 四、四个必须避开的坑

1. **不要开 `synchronize: true`**：会按实体自动改表，删列不提示。本项目为 `false`，保持。
2. **N+1 查询**：循环里调 `findOne` 是反模式，应使用 `relations` 或一次 JOIN 查完。
3. **事务要用 `tx`**：`db.transaction(async (tx) => ...)` 内部所有操作必须走 `tx`，用外层 repo 会跑到事务之外，出错不回滚。
4. **改了实体必须写迁移**：否则本地能跑、别人拉下来崩。可加漂移检查兜底（见下）。

## 五、补回 Prisma 的强一致：只读漂移检查

`check.ts` 目前只验证连接与实体元数据，不比对真实表结构。TypeORM 自带 diff 引擎，可以只读使用：

```ts
const diff = await db.driver.createSchemaBuilder().log()
if (diff.upQueries.length) {
  console.error('实体与数据库结构不一致，缺少迁移：')
  for (const q of diff.upQueries) console.error('  ' + q.query)
  process.exitCode = 1
}
```

接到 `pnpm db:check` 里，CI 跑一次即可拦住"改了实体忘写迁移"。注意与 `synchronize` 同源，可能有假阳性（默认值、索引名声明不全时会报差异），首次运行需人工核对。

## 六、关于 Prisma

卖点是"schema 即唯一真相、类型自动生成"，适合从零起步的新项目。本项目无此契机，学了也用不上。以后新起服务时花两天看官方 Getting Started 即可，迁移成本低，不需要提前押注。

## 七、运维提醒

- `data-source.ts` 中 `migrationsRun: false`，启动不会自动迁移，部署/CI 必须显式执行 `pnpm db:migrate`，否则新环境缺表。
- 迁移历史只由 TypeORM 管理，`_prisma_migrations` 残留表已清理。
## 八、实战：备份后清空运行、API 密钥和发布版本

日期：2026-12-09。本节记录项目中实际做过的两次清理。这里只整理学习材料，本次没有再次执行删除。

### 1. 删除了什么，保留了什么

| 顺序 | 表 | 实际删除数量 | 用途 |
| --- | --- | ---: | --- |
| 第一次 | WorkflowRunEvent | 195 | 运行事件日志 |
| 第一次 | WorkflowNodeRun | 57 | 每个节点的执行记录 |
| 第一次 | WorkflowRun | 19 | 一次完整流程的运行记录 |
| 第一次 | AppApiKey | 10 | 应用对外调用的 API 密钥记录 |
| 第二次 | WorkflowRelease | 3 | 已发布的工作流快照 |

第二次还把 `App.publishedReleaseId` 置为 `NULL`，表示应用未发布；没有删除 App 本身。保留了账号、工作空间、10个应用、10份工作流草稿、模型连接和知识库。这里删除的是**应用 API Key**，不是模型服务商密钥，也不是登录会话。

### 2. 第一次清理：实际执行的删除 SQL

```sql
DELETE FROM "WorkflowRunEvent";
DELETE FROM "WorkflowNodeRun";
DELETE FROM "WorkflowRun";
DELETE FROM "AppApiKey";
```

这些语句没有 `WHERE`，因此删除对应表的全部记录，不限工作空间。仅在明确要清空整张表时使用。`DELETE` 删除行，表结构、索引和约束仍保留。

按这个顺序是因为存在外键：

```text
WorkflowRunEvent.runId ──→ WorkflowRun.id
WorkflowNodeRun.runId  ──→ WorkflowRun.id
WorkflowRun.apiKeyId   ──→ AppApiKey.id
```

先删子记录，再删运行主记录，最后删密钥。前两条外键本身具有 `ON DELETE CASCADE`，删除 WorkflowRun 也会级联清理这两张子表；本次仍显式删除，方便明确核对每张表的范围。这里没有执行 `TRUNCATE ... CASCADE`，也没有删除表。

### 3. 第二次清理：实际执行的发布重置 SQL

```sql
UPDATE "App"
SET "publishedReleaseId" = NULL
WHERE "publishedReleaseId" IS NOT NULL;

DELETE FROM "WorkflowRelease";
```

`App.publishedReleaseId` 引用了 `WorkflowRelease.id`，所以必须先解除应用的发布引用，才能删版本。`WorkflowRun.releaseId` 和 `AppApiKey.releaseId` 也引用发布版本，本次执行时运行表和密钥表已经为空；如果后来又产生了引用，不能直接照抄第二次清理，应先核对，外键会阻止不合法的删除。

发布版本全部删除后，当前发布代码按“该应用最大版本号 + 1”分配版本，因此下次发布从 `v1` 开始。草稿的修订号 `rN` 没有重置，它和发布版本号是两套编号。

### 4. 事务和锁：脚本实际如何保护操作

两次操作均由 TypeORM QueryRunner 开启 `REPEATABLE READ` 事务，成功时提交，异常时回滚。下面是等价的 SQL 事务开头；不是说脚本只执行了一个拼接好的 SQL 文件。

```sql
BEGIN;
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
SET LOCAL lock_timeout = '10s';
```

第一次实际锁表语句：

```sql
LOCK TABLE "WorkflowRunEvent", "WorkflowNodeRun", "WorkflowRun", "AppApiKey"
IN ACCESS EXCLUSIVE MODE;
```

第二次实际锁表语句：

```sql
LOCK TABLE "App", "WorkflowRelease", "AppApiKey", "WorkflowRun"
IN ACCESS EXCLUSIVE MODE;
```

这个锁会暂时阻塞其他连接对这些表的普通读写，直到事务结束。拿不到锁并超过10秒就报错；`lock_timeout` 限制的是等待锁的时间，不是整个备份操作的耗时。锁定、备份、校验、删除、删后校验都在同一事务期间，所以执行时应避免长时间占锁。

脚本也实际执行了下面的查询；如果有排队中或执行中的任务，就中止并回滚，不删除数据：

```sql
SELECT status, count(*)::int AS count
FROM "WorkflowRun"
WHERE status IN ('running', 'queued')
GROUP BY status;
```

这次查询为空，才继续操作。成功路径最后调用 `commitTransaction()`，对应提交事务；失败路径调用 `rollbackTransaction()`，撤销本事务尚未提交的修改。**提交之后再执行 ROLLBACK，不能撤销已经提交的删除**，那时要依靠备份恢复。

### 5. 备份和校验时执行的 SQL

先列出当前 schema 的所有普通表：

```sql
SELECT tablename
FROM pg_tables
WHERE schemaname = current_schema()
ORDER BY tablename;
```

脚本逐表执行以下模式的查询，把每行转成 JSON 文本。下面以运行表举例，实际也读取了其他表：

```sql
SELECT row_to_json(t)::text AS value
FROM "WorkflowRun" t;
```

压缩、写文件、重新解压读取、核对备份中的每表记录数，以及计算 SHA-256，都是 Node.js 脚本完成的，不是 SQL 命令。备份验证通过后才执行 DELETE。

删除后逐表执行行数检查，示例如下：

```sql
SELECT count(*)::int AS count FROM "WorkflowRunEvent";
SELECT count(*)::int AS count FROM "WorkflowNodeRun";
SELECT count(*)::int AS count FROM "WorkflowRun";
SELECT count(*)::int AS count FROM "AppApiKey";
SELECT count(*)::int AS count FROM "WorkflowRelease";
```

第一次前四张表均为0；第二次 WorkflowRelease 也变为0。其他表的行数与备份快照逐一核对，未变化。行数核对只说明行数未变化，不代表做过逐字段内容比对；第二次对 App 发布引用的修改是明确授权的预期修改。

### 6. 两份备份有什么区别

| 备份目录（UTC 时间） | 备份时点 | 包含什么 |
| --- | --- | --- |
| `.local/backups/2026-12-09T14-32-41-065Z/` | 第一次删除之前 | 清理前所有表数据，包括运行、应用密钥、发布版本 |
| `.local/backups/2026-12-09T14-36-38-542Z/` | 第二次删除之前 | 运行和密钥已经清空，仍包含3个发布版本及应用发布引用 |

每个目录包含 `database-data.json.gz`、`SHA256SUMS`、`cleanup-summary.json`。它们是**数据备份**，不含数据库建表结构、外部向量库或上传文件，也没有把 `.env` 放进去。恢复需要匹配的迁移结构、正确的外键插入顺序，以及原有加密主密钥；不能直接作为 SQL 文件导入。若要找回第一次删除的运行或密钥记录，应使用第一份备份。

本机执行脚本位于 `.local/backup-clear-runs.ts` 和 `.local/backup-clear-releases.ts`，仅用于追溯本次操作，不是日常启动命令，不要随意重跑。整个 `.local/` 目录已被 Git 忽略；备份文件权限为600、目录为700，不把真实密钥和备份数据写入学习文档。

### 7. 用于日常查询的只读练习

下面只读取数据，可以用于熟悉当前状态：

```sql
-- 查看应用当前是否发布。
SELECT id, name, "publishedReleaseId"
FROM "App"
ORDER BY "updatedAt" DESC;

-- 查看发布版本列表；清理后应为空，重新发布后会出现新版本。
SELECT id, "appId", version, "sourceRevision", "createdAt"
FROM "WorkflowRelease"
ORDER BY "createdAt" DESC;
```

表名和驼峰列名使用双引号，例如 `"WorkflowRun"`、`"publishedReleaseId"`；字符串值用单引号，例如 `'running'`。两者不能互换。
