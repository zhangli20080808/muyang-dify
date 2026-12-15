# 织流单机部署与验收

适用于一台 x86_64 Linux ECS，预设项目用户 zhiliu、目录 /srv/zhiliu、Node.js 22.12+、pnpm 10、Docker Compose、systemd 与已配置域名证书的 Nginx。部署前核对 CPU 架构、内存和磁盘、域名与证书、端口占用、模型与嵌入服务可达性。以下是待目标服务器实测的方案。

## 首次安装

1. 上传受版本管理的源码和锁文件，排除本地环境文件、备份、node_modules 和构建产物。由项目用户执行 `pnpm install --frozen-lockfile` 和 `pnpm setup:env`，设置 .env 权限 600。按 .env.example 检查环境。设置正式 APP_ORIGIN、独立 ADMIN_EMAIL 和强随机 ADMIN_PASSWORD，保管好 JWT_SECRET、MODEL_ENCRYPTION_KEY、数据库和向量库凭据。不要复制本机开发登录配置。
2. 设置 DISABLE_REGISTRATION=true 和 NEXT_PUBLIC_DISABLE_REGISTRATION=true，前者由 API 启动时读取，后者在 Web 构建时隐藏入口。API_URL 保持 http://127.0.0.1:4301。确认 .env 可由 systemd 读取，禁止 shell 展开式变量。首次初始化前确认管理员邮箱与密码，已有账号不会被种子覆盖。
3. 在根目录启动数据服务，确认 postgres 为 healthy、Qdrant 已就绪，再迁移和构建。

```sh
docker compose -p zhiliu --env-file .env -f infra/compose.dev.yml -f infra/compose.restart.yml up -d postgres qdrant
pnpm db:migrate
pnpm db:seed
pnpm build
```

4. 检查 infra/zhiliu@.service 中 pnpm 绝对路径及服务用户 PATH，确保能找到 node。管理员安装该模板至 /etc/systemd/system，执行以下命令。

```sh
systemctl daemon-reload
systemctl enable --now zhiliu@api zhiliu@worker zhiliu@web
curl -fsS http://127.0.0.1:4301/api/v1/health/ready
```

5. 在现有 HTTPS 站点 server 内 include /srv/zhiliu/infra/nginx-location.conf，执行 `nginx -t` 成功后重载。安全组仅允许业务 HTTPS 及受限管理来源，数据库、向量库和三个应用端口保持本机可见。就绪失败用 `journalctl -u zhiliu@worker -u zhiliu@api -n 80` 排查，检查容器和 Worker 心跳。

## 验收与回退

检查公开入口的 /api/v1/health/ready、登录、学习进度刷新、发布后连续对话、流式与取消。知识问答还需要单独配置可用的嵌入服务和聊天模型。用下方题集复测，不要仅凭进程存活判断可用。

升级前暂停写入并停止 Worker，在一致时间点备份 PostgreSQL、Qdrant 存储和加密密钥，保留上一版代码与锁文件，异机试恢复。升级失败先停新服务，确认迁移兼容再恢复旧版本；遇到不兼容结构，在隔离实例恢复同批备份并验证后切换，避免覆盖线上新数据。

## 知识问答评测

在空知识库上传原名 evaluation-guide.md，索引完成后使用知识库问答模板，选库、模型并发布。先运行 `node scripts/evaluate.mjs --list` 离线检查 20 题。用环境变量 EVAL_URL（站点根地址）、EVAL_APP_ID 和 EVAL_APP_KEY（本次发布的应用密钥）运行 `node scripts/evaluate.mjs`，需允许每分钟 20 次，实际会提交 20 次模型任务并产生相应费用。完成后撤销临时密钥。

前 16 题检查关键词和编号是否指向指定文件，后 4 题检查资料不足时的拒答。输出题目、运行标识、发布版本、通过情况、引用与耗时，失败时退出码非零。用同样题集对比修改前后版本，人工复查引用行与答案含义。规则通过率无法代替人工判断，调用费用请按实际供应商账单核对。
