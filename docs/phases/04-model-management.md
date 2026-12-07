# 四期：模型服务管理

日期：2026-12-07。核心模型管理闭环已实现并完成下列验收；尚未覆盖项目单独注明。

## 闭环与权限

工作台“模型服务” → 新增连接 → 真实测试 → 工作流节点下拉选择 → 保存并运行。owner/admin 管理，editor/viewer 可读取连接和目录，跨空间返回 404。沿用 Passport JWT。

## 数据与安全

新增 ModelConnection：id、workspaceId、name、baseUrl、encryptedKey、models（JSONB）、enabled、tokenParameter、disableThinking、createdAt、updatedAt。所属空间外键级联，按空间建立索引。迁移 Models1796600000000 只新增表，不重置数据，synchronize 保持 false。

密钥 AES-256-GCM 加密，使用独立 MODEL_ENCRYPTION_KEY，随机 IV，并将空间/连接 ID 作为认证数据。密文列 select:false，响应显式白名单投影，不返回密钥或密文。省略 apiKey 表示保留，不能用空串清空。日志不记录供应商响应正文。加密主密钥要私下备份，不能随意旋转；本版尚不提供自动主密钥轮换。

MODEL_ALLOWED_HOSTS 默认 api.deepseek.com,api.openai.com。网页只接受允许域名的 HTTPS Base URL，无账号密码、非默认端口、查询、fragment；不跟随重定向。首次扩展供应商域名需由部署者修改白名单并重启，已有允许域名下的连接和模型修改不需重启。本版不支持自托管 HTTP/内网模型。

## 配置与兼容

运行 pnpm setup:env 为现有 .env 补充主密钥，保留原密码；运行 pnpm db:migrate 增量迁移。主密钥首次配置后 API 与 Worker 都需由使用者重启，未重启时可能提示加密配置未就绪。日常编辑连接无需重启。

LLM config 新增可选 connectionId。旧草稿省略它时，继续使用服务端 MODEL_* 配置；新草稿只保存连接 ID 和模型标识，不写入凭据。运行创建校验空间和连接，Worker 每次模型调用重新检查连接归属及启用状态、解密密钥；排队后修改连接会使用执行时配置，停用后后续调用明确失败，不自动回退到旧模型。

## 接口增量

W=/api/v1/workspaces/{workspaceId}。本期新增 4 个：GET/POST W/model-connections、PATCH W/model-connections/{connectionId}、POST W/model-connections/{connectionId}/test。更新三期 GET W/models，追加 connections 目录，旧 configured/models 保留。测试 Body 为 {model}，返回 ok、model、durationMs 和失败时 errorCode；真实测试可能产生少量费用，不保存生成文本。

Apifox 增量 /openapi/phase-04.json，详见生成清单 docs/api/phase-04.md。旧阶段接口复用，不重复加入本期增量。

## 验证记录

- 增量迁移通过，保留已有数据；pnpm typecheck 10 个包通过。
- pnpm test:model-providers：2 项，通过随机 IV、认证篡改、空间绑定及地址策略。
- LIVE_MODEL_TEST=true pnpm test:models：通过加密/响应脱敏、更新保留密钥、跨空间隔离、viewer 拒绝写入、目录及停用；真实连接测试成功，绑定连接的 API → Worker → DeepSeek 流程成功。最终测试使用随机隔离 schema，完成后删除该测试 schema，不触碰用户数据。
- pnpm test:openapi 3 项通过；8 项协议/保存队列/撤销重做测试及模型变量透传测试通过。
- pnpm test:engine 10 项通过；pnpm test:execution 隔离 schema 回归通过快照、双 Worker 领取、权限、事件回放、取消及进程丢失恢复。
- 临时目录 next build --webpack 成功，生成 9 个静态页面，包含新模型设置动态路由。
- 独立 API 4319 / 前端 4318 浏览器验收：登录、脱敏列表、真实测试连接成功（559ms）、不填新密钥保存、节点下拉绑定、保存与刷新恢复。临时服务已关闭；用户 4300/4301 服务未启停。
- 测试工作空间保留“DeepSeek（网页配置）”加密连接，便于查看。截图位于 docs/screenshots/model-management。

尚未覆盖：本轮 UI 改造后的断网、401、双窗口冲突回归未补齐，模型管理页新连接完整表单提交及手机布局未做浏览器验收；创建和权限已由 API 集成测试覆盖。浏览器绑定流程未在用户 Worker 上再次调用，因为新加密变量需用户先重启；真实执行已在隔离集成测试验证。暂不提供连接硬删除和主密钥轮换。
