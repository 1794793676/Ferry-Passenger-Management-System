# 海渡客运交付 Goal 交接

更新时间为 2026-12-05 Asia/Shanghai。目标、证据和遗留项见 FINAL_GOAL、FINAL_TEST_MATRIX 与 FINAL_ACCEPTANCE_REPORT。初始 HEAD 为 40e9717，开始时工作区干净。

## 当前现场

- 已提交数据/测试与时区修复 ac01229，前端及浏览器验证修复 4b354d8。最终交付文档作为同一功能分支上的后续提交。
- Cloud 中演示 MySQL 8.0.46 在 43306，库名 ferry_demo；回归实例在 43307，ferry_regression 做核心回归，ferry_ui_test 为演示库备份的可写浏览器副本。演示 API 9183，前端 3000，答辩从根地址进入。
- 截图、脱敏日志、性能 JSON 及私有数据库备份位于本次运行环境 `/workspace/scratch/ferry-final`。JDK 17、Maven 和临时测试依赖位于 `/tmp/ferry-tools`。新环境可用 README 的可迁移流程重建。

## 验证与决策

- 22 项中 Verified 21、Blocked 1。业务、数据、三角色真实循环、七个视口、通知进出和可执行构建均通过。PowerShell 250 项、API 9 组、后端 14 个单测，前端锁文件、单测、类型及构建通过。
- Firefox ESR 153.5.1 已追加 16 项布局检查，发现并修复 1366 视口掉列。真实硬件加速帧率是遗留验收项，Safari/WebKit 与移动端真机未覆盖。演示使用生成海洋图、共享背景、装饰层折射及低动态工作台。当前环境的持续运行与截图只供本次验收使用。
- 原旧库未连接，已用安全独立库交付。备份和测试 fixture 不同步入 Git。需要继续时先检查应用端口、剩余可售日期及已归档的 PR 检查结果，再决定是否补实机证据。
