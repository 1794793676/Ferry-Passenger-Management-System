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

## 专用课程演示库

使用仅供演示的本机 MySQL 8 实例。工具固定写入 `ferry_demo`，其选项文件只接受一个 `[client]` 节和本机 TCP 连接，需要 0600 权限。示例中的密码值应在本机编辑，文件保存在仓库之外。

```ini
[client]
host=127.0.0.1
port=3306
user=local_demo_initializer
password=在本机填入
protocol=tcp
```

从仓库根目录执行：

```bash
python -m pip install 'PyMySQL[rsa]==1.1.2'
python database/seed-demo.py --environment demo --mysql-config /path/to/demo.cnf --backup-dir /path/to/private-backups
```

首次运行创建库，执行 01、03 至 07 迁移并备份建成的空结构。随后在事务内初始化基础数据、PBKDF2 账号和上海时间排班。有来源未确认的业务记录时工具退出。已初始化的数据库通过 `ferry_demo_seed` 确认来源，重跑补齐未来日期并保留用户资料、密码、已排班次和订单。若演示船舶或航线配置已发生改动，应先核对原始排班及备份，再决定是否使用新的专用实例。生产及个人业务库按上文单独维护。

每次执行保存带时间戳的 gzip SQL 备份，校验可解压性并打印 SHA256。恢复前创建一个不同的空库，使用专用测试实例和私有连接配置恢复。例如：

```bash
mysql --defaults-file=/path/to/test.cnf -e 'CREATE DATABASE ferry_ui_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci'
gzip -dc /path/to/private-backups/backup.sql.gz | mysql --defaults-file=/path/to/test.cnf ferry_ui_test
```

备份包含演示用户的凭据哈希和会话摘要，使用私有目录。恢复实例供会写入的浏览器回归和答辩排练。回归或排练使用各自后端进程、JWT 和数据库连接，Vite 的 `FERRY_API` 指向对应后端。
