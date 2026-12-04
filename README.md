# 海渡客运

面向管理员、售票员和乘客的轮渡码头客运管理系统。支持航线、船舶与排班管理，在线购票和窗口出票，模拟支付、退改签、逐票检票、电子船票和运营报表。课程演示使用虚构的湛江周边轮渡业务、人物、票价和班表。

| 目录 | 内容 |
| --- | --- |
| [frontend](frontend/) | Vue 3、Vite、Element Plus、ECharts、Ocean Liquid Glass 设计系统和浏览器检查 |
| [backend](backend/) | Spring Boot 2.7、MyBatis、Maven 多模块后端和业务测试 |
| [database](database/) | MySQL 8 数据字典、ER 图、数据库设计与演示初始化工具 |
| [docs](docs/) | 课程任务书、最终验收和答辩流程 |

## 环境要求

JDK 17、Maven 3.9、MySQL 8.0.16+、Node.js 22.12+。演示初始化另需 Python 3.11+、PyMySQL 及 MySQL 8 的 `mysql`、`mysqldump` 客户端。业务时间使用上海时间。需要替换数据库主机、端口、库名和账号时，设置 `FERRY_DB_HOST`、`FERRY_DB_PORT`、`FERRY_DB_NAME` 和 `FERRY_DB_USER`。

## 课程演示启动

1. 在本机准备专用 MySQL 实例和私有 `[client]` 连接配置。初始化工具会创建或扩展该实例上的 `ferry_demo`，每次写入前备份，保留已有账号与订单。配置、权限和恢复步骤见 [数据库说明](database/README.md)。

   ```bash
   python3 -m venv ../ferry-demo-venv
   . ../ferry-demo-venv/bin/activate
   python -m pip install 'PyMySQL[rsa]==1.1.2'
   python database/seed-demo.py --environment demo --mysql-config /path/to/demo.cnf --backup-dir /path/to/private-backups
   ```

2. 在仓库根目录启动后端。建议为运行账号授予演示库的 `SELECT, INSERT, UPDATE, DELETE`。正常业务库按[迁移说明](database/README.md)初始化，并按[后端说明](backend/README.md)设置首个管理员。课程演示库中的固定账号由上一步创建。

   ```bash
   export FERRY_DB_HOST=127.0.0.1 FERRY_DB_PORT=3306 FERRY_DB_NAME=ferry_demo FERRY_DB_USER=ferry_app
   read -rsp 'MySQL 密码 ' FERRY_DB_PASSWORD
   export FERRY_DB_PASSWORD
   export FERRY_JWT_SECRET="$(openssl rand -base64 32)"
   (cd backend && mvn package)
   java -jar backend/sky-server/target/sky-server-1.0-SNAPSHOT.jar
   ```

3. 在另一个终端启动前端。访问终端给出的地址，通常为 `http://localhost:5173/`。接口文档在后端的 `/doc.html`。

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

   前端将 `/api/` 代理到本机后端的 8080 端口。自定义后端端口时在启动 Vite 前设置 `FERRY_API`。正式部署需要将同源 `/api/` 转发到对应后端。

| 角色 | 用户名 | 课程演示密码 |
| --- | --- | --- |
| 管理员 | `admin` | `Admin@2026` |
| 售票员 | `clerk` | `Clerk@2026` |
| 乘客 | `guest` | `Guest@2026` |

固定密码仅供专用开发和课程演示环境。生产环境使用自行生成的账号凭据和持久保管的 JWT 密钥。

## 验证与答辩

- 基础检查分别运行 `cd frontend && npm ci && npm test && npm run typecheck && npm run build` 与 `cd backend && mvn clean package`。
- 业务测试连接独立 MySQL 测试实例。用[数据库说明](database/README.md)的迁移脚本准备独立库，设置后台的连接变量和 `FERRY_ADMIN_PASSWORD`，保持测试管理员名 `ferry_admin`。在仓库根目录运行 `FERRY_TEST_BASE=http://127.0.0.1:8080/api python frontend/taskbook-check.py`。需安装 Python `requests`。同样可运行 `frontend/timeflow-check.py` 和 `backend/scripts/verify-practice.py`，两者各等待约五分钟。
- PowerShell 7 烟测从 `backend/` 运行 `pwsh -NoProfile -File scripts/smoke-ferry.ps1`。数据库连接必须指向专用本机测试实例。脚本创建并清理仅供本次执行的随机测试库。
- 浏览器验收使用 Playwright Core 和 Chromium，具体命令、场景、日志及截图见 [最终测试矩阵](docs/FINAL_TEST_MATRIX.md) 和 [验收报告](docs/FINAL_ACCEPTANCE_REPORT.md)。可写浏览器检查使用演示备份恢复出的副本。另有独立浏览器模拟模式 `npm run build -- --mode demo --outDir dist-demo`，用于无后端的组件教学。
- 答辩按管理员查看报表与排班、乘客查询及锁座购票、售票员逐票检票、管理员复查售票量与净收入的顺序演示。退票和改签使用独立、未检票且符合时限的订单。具体步骤见 [验收报告](docs/FINAL_ACCEPTANCE_REPORT.md)。

支付和二维码属于课程模拟。玻璃折射为装饰模拟。浏览器性能、测试环境和剩余验证范围记录在 [验收报告](docs/FINAL_ACCEPTANCE_REPORT.md)。数据库备份、运行数据和私有配置保存在源码目录之外。
