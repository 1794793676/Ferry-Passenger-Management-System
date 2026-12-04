# 海渡客运最终测试矩阵

运行记录和截图位于执行环境的 `/workspace/scratch/ferry-final/`。仓库内浏览器脚本使用 Playwright Core 与 Chromium。Firefox ESR 追加检查通过 WebDriver BiDi 完成。涉及写入的检查均连接独立测试库或演示副本。

| 编号 | 检查 | 预期 | 实际 | 状态 | 证据 |
| --- | --- | --- | --- | --- | --- |
| DAT-01 | 三角色课程账号登录 | 后端认证成功，角色及落地请求正确，密码安全存储 | 3 组登录、落地请求及退出 HTTP 200，28 账号角色和 PBKDF2 格式正确 | Verified | `demo-login-final.log`、`demo-final-audit.log` |
| DAT-02 | 演示和测试隔离 | 实例、库、数据边界明确 | 43306 的 `ferry_demo` 与 43307 的 `ferry_regression`、`ferry_ui_test` 分离，演示库未见已知测试航线或测试账号标记 | Verified | `demo-final-audit.log` |
| DAT-03 | 备份恢复和重复初始化 | 可恢复，已有业务记录保留，日期可扩展 | 备份恢复后 28 账号、336 班次、432 单及净收入 14,195.60 元。重复新增 0，跨日新增 14；最终 196 可售班次及 10,528 个可售座位 | Verified | `seed-first.log`、`seed-repeat.log`、`backup-restore.log`、`seed-rolling-final.log` |
| API-01 | 注册、登录、退出、角色与数据权限 | 账号及常规入口可用，越权被拒绝 | 任务书 API 9 组通过，账号套件通过资料、密码、错误次数锁定、启停、重置和删除 | Verified | `taskbook-final.log`、`accounts-final.log` |
| API-02 | 航线、船舶、批量排班与座位订单 | 约束一致，重复库存仅一个成功 | 通过五座限制、组合唯一约束、批量及冲突检查、过往编辑保护、主动取消、并发同座出票与失败回滚 | Verified | `taskbook-final.log`、`schedule-edit-final.log`、`powershell-smoke-final.log` |
| API-03 | 班次状态、时区及实际五分钟锁座 | 到站退化状态正确，过期座位可再次锁定 | 全局 UTC 的回归实例中，应用 JDBC 会话 +08:00；实等发船、到港、5 分钟锁座释放及二次锁座均通过 | Verified | `inventory-timezone-baseline.log`、`mysql-session-zones.log`、`timeflow-final.log` |
| API-04 | 支付超时、退款与改签、检票与财务 | 支付超时释放；退改和检票与库存、票款一致 | 保持原时限实等支付超时，独立订单退款改签，拦截重复检票，周期报表及 Excel/打印通过。测试航线净额 220 元与数据库一致 | Verified | `payment-expiry-final.log`、`taskbook-final.log` |
| API-05 | PowerShell 全量烟测与历史升级 | 新库迁移、业务及 05 升级可验证 | 250 项通过，烟测仅清理本次随机生成的测试库 | Verified | `powershell-smoke-final.log` |
| DB-01 | 约束及真实库一致性 | 主外键、唯一约束、票、座、检票和密码一致 | 回归库 14 张业务表、2 个视图、22 个外键、19 个唯一约束、11 个 CHECK，五项违规检查均为 0。演示库排班、港口衔接和库存关联检查均为 0 | Verified | `database-final.log`、`demo-final-audit.log` |
| VIS-01 | 三角色页面、窗口和运行时 | 页面可操作、弹层可关闭、键盘焦点恢复 | 27 张截图、32 次实际 API 请求记录、匿名访问 401、控制台无警告或错误 | Verified | `screenshots/final/final-browser.json`、`browser-final.log` |
| VIS-02 | 1920×1080 至 390×844 七视口 | 无页面横向溢出、无导航覆盖、首屏和窗口网格合理 | 21 项几何检查覆盖乘客首页、选座与售票员工作区。窗口为 4/3/3/3/2/2/1 列。实际长航线、港口和船舶名称在三种视口无页面横向溢出 | Verified | `screenshots/delivery/delivery-browser.json`、`long-text-final.log` |
| VIS-03 | Firefox ESR 153.5.1 实际视口与角色界面 | 三角色登录与退出、七个窗口宽度、船舱和报表可操作 | 16 项布局检查通过。1366×768 保持三列，390×844 的选座标题、返回键和进度条在导航下方。未记录控制台错误 | Verified | `firefox-browser.log`、`screenshots/firefox/firefox-browser.json`、`chromium-compat.log` |
| BIZ-01 | 答辩三角色浏览器闭环 | 查询、两座锁定、支付、票、检票和报表相连 | 实际浏览器逐步完成；订单确认后付款、真实电子票、同票重复检票 409、报表售票数增 2 且净额增加等于本单票款 | Verified | `delivery-browser.log`、`screenshots/delivery/` |
| BIZ-02 | 真实页面业务模块 | 可读、可操作，动作遵守后端规则 | 认证、班次、角色导航、购票视觉、订单支付/打印/退改、管理写入、窗口出票检票与报表模块通过 | Verified | `auth-browser.log`、`layout-browser.log`、`*-extended.log` |
| ENG-01 | 前端锁文件安装、单测、类型及生产构建 | 从干净目录全部通过 | 干净目录锁文件安装、1 个单测、类型检查和 Vite 构建通过 | Verified | `frontend-clean-final.log` |
| ENG-02 | 后端实际 JDK 17 构建 | 通过 Maven reactor 及现有测试 | Maven 3.9.11、JDK 17.0.18，后端构建成功，14 个单测通过 | Verified | `backend-final.log` |
| PERF-01 | 1440×960 实测帧率、长任务和路由资源 | 能说明可测的质量与材料降级 | 软件渲染三轮采样，班次与报表滚动有所改善，实际数字与限制见报告 | Verified | `performance-final.json`、`performance-delivery.json` |
| PERF-02 | 硬件加速桌面 | 普通实体桌面的主要交互帧率 | 当前环境未暴露 GPU，Chromium 的性能样本使用 SwiftShader 软件合成。Firefox 的追加验证覆盖兼容布局 | Blocked | `performance-delivery.json`、`firefox-browser.log` |

## 动效矩阵

| 编号 | 用户目标 | 观察与证据 | 状态 |
| --- | --- | --- | --- |
| MOT-01 | 1 环境光流动、2 焦散、3 跟随高光、4 装饰折射、5 磁吸、6 弹簧、7 水波 | 场景测试比较连续 Canvas 帧、指针与装饰属性、可点击尺寸、弹簧及波纹的出现和释放。工作台背景静态降级，前台保留动态层。本地海洋图叠加细水纹。 | Verified |
| MOT-01 | 8 共享元素、9 错峰、10 空间过渡、11 视差、12 导航滑块、13 页面过渡、14 卡片悬浮 | 实际走登录、班次、选座、订单及电子票，观察过渡层、场景复用、滑块位置与载入错峰。离开交互恢复。 | Verified |
| MOT-03 | 15 选座状态、16 动态表单、17 倒计时环、18 数字变化、19 支付成功、20 票据展开 | 实际锁座后才出现已选，窗口选座按原规则，双乘客表单和金额切换，模拟支付失败和成功分支及票面过渡。证据 `booking-extended.log`、`orders-extended.log`、`delivery-browser.log`。 | Verified |
| MOT-04 | 21 KPI 数字、22 图表渐绘、23 检票反馈 | 报表测试记录数字变化与 Canvas 渐绘帧，对照六组真实响应；检票测试观察成功图形、水波和状态。证据 `reports-extended.log`、`service-extended.log`。 | Verified |
| MOT-02 | 24 抽屉、25 弹窗、26 骨架、27 消息进出 | 组件预览验证抽屉、弹窗动画和焦点恢复、骨架流光以及提示出现与离场。真实停航通知共 12 条，验证分页进出各自触发 opacity 过渡，减少动画仍能完成翻页。证据 `notice-motion-final.log`。 | Verified |
| MOT-01 | 28 减少动画、29 兼容降级、30 后台暂停 | Chromium 实测减少动画模式、文档不可见 Canvas 停止、无 Canvas 环境和不可用高级滤镜的替代效果。证据 `scene-extended.log`、`components-browser.log`。 | Verified |

## 浏览器复现入口

安装 Playwright Core 的工具目录通过 `NODE_PATH` 提供给 Node，用 `CHROMIUM_EXECUTABLE` 指定 Chromium。只读走查从仓库根目录运行 `node frontend/design-system/preview/final-check.cjs`，输入 `OCEAN_APP_URL`、`OCEAN_TEST_ADMIN`、`OCEAN_TEST_CLERK`、`OCEAN_TEST_PASSENGER` 和三个角色密码变量。`FERRY_ADMIN_PASSWORD` 用于管理员，`OCEAN_TEST_CLERK_PASSWORD` 和 `OCEAN_TEST_PASSENGER_PASSWORD` 用于售票员与乘客。设置 `OCEAN_FINAL_OUTPUT` 可保存截图及脱敏请求摘要。

真实浏览器闭环在演示备份复本运行 `node frontend/design-system/preview/delivery-check.cjs`；设置 `FERRY_UI_TEST_URL` 指向复本的本机前端，用 `FERRY_UI_TEST_ALLOW_WRITES=1` 显式开启写入。三角色用户名仍用 `OCEAN_TEST_ADMIN`、`OCEAN_TEST_CLERK` 和 `OCEAN_TEST_PASSENGER`，密码通过对应的 `OCEAN_TEST_ADMIN_PASSWORD`、`OCEAN_TEST_CLERK_PASSWORD` 和 `OCEAN_TEST_PASSENGER_PASSWORD` 传入。
