# 数据库

数据库使用 MySQL 8，默认名称为 `ferry_terminal`。项目内唯一的迁移脚本位于 [backend/sky-server/src/main/resources/db/ferry](../backend/sky-server/src/main/resources/db/ferry/)，与后端集成测试使用同一套文件。

## 初始化本地新库

使用能创建 `ferry_terminal` 的本地 MySQL 管理账号。在仓库根目录启动 `mysql -u root -p --default-character-set=utf8mb4`，然后执行：

```sql
SOURCE backend/sky-server/src/main/resources/db/ferry/01-schema.sql;
SOURCE backend/sky-server/src/main/resources/db/ferry/03-account-module.sql;
SOURCE backend/sky-server/src/main/resources/db/ferry/04-operations.sql;
SOURCE backend/sky-server/src/main/resources/db/ferry/05-business-completion.sql;
SOURCE backend/sky-server/src/main/resources/db/ferry/06-sailing-archive.sql;
SOURCE backend/sky-server/src/main/resources/db/ferry/07-practice-policy.sql;
```

`02-demo.sql` 是可选的历史样例。如需导入，请在专用样例库中于 `01` 后、`03` 前执行。其三个样例账号预设为禁用。登录账号通过[后端管理员初始化和注册流程](../backend/README.md)创建。

已有数据库只按顺序补齐尚未执行的迁移。部分脚本包含 `ALTER TABLE`，应用前应核对当前结构和迁移记录。

## 设计资料

- [ER 关系图](ER关系图.md)
- [数据字典](数据字典.md)
- [数据库设计方案](轮渡码头客运管理系统_数据库设计方案.md)
- [数据库实践报告](../backend/docs/数据库应用实践报告.md)
