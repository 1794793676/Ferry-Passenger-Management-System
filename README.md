# 海渡客运

面向管理员、售票员和乘客的轮渡码头客运管理系统。前端使用 Vue 3、Vite、Element Plus 和 ECharts，后端使用 Spring Boot、MyBatis 和 MySQL 8。

| 目录 | 内容 |
| --- | --- |
| [frontend](frontend/) | Ocean Liquid Glass 前端、设计系统、测试源码与验收文档 |
| [backend](backend/) | Maven 多模块后端、接口说明和测试源码 |
| [database](database/) | 初始化说明、数据字典、ER 图和数据库设计方案 |
| [docs](docs/) | 课程任务书 |

## 本地启动

准备 JDK 17、Maven、MySQL 8 和 Node.js 22.12 或以上版本。

1. 按[数据库初始化说明](database/README.md)准备本地库。迁移 SQL 统一放在 [backend 的数据库资源目录](backend/sky-server/src/main/resources/db/ferry/)。
2. 按[后端说明](backend/README.md)设置数据库连接、JWT 密钥和首个管理员密码。在 `backend/` 执行 `mvn package`，再执行 `java -jar sky-server/target/sky-server-1.0-SNAPSHOT.jar`。默认接口地址为 `http://127.0.0.1:8080`，接口文档为 `/doc.html`。
3. 在 `frontend/` 执行 `npm ci` 和 `npm run dev`，打开终端给出的访问地址。Vite 默认把 `/api/` 代理到本机 `8080`；自定义后端端口时设置 `FERRY_API`。
4. 使用自己初始化的管理员账号登录。管理员可在用户管理中创建售票员，乘客通过登录页注册。

## 验证与发布

- 前端执行 `npm test` 和 `npm run build`。正式部署需要将同源 `/api/` 请求转发到后端。
- 后端执行 `mvn test`。接口及浏览器联调脚本可能写入数据，请用独立的本地测试库。
- 前端验收范围和历史测量见 [UI 重构最终报告](frontend/docs/ui-refactor/UI_REFACTOR_FINAL_REPORT.md)。报告中的原始截图、日志和机器采样留在本地工作区。
- 此目录是提交范围。MySQL 运行数据、导出备份、本机凭据、构建产物和旧交付压缩包留在本地。
