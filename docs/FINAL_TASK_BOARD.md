# 海渡客运最终任务板

状态使用 Pending、Investigating、Implementing、Testing、Failed、Reopened、Verified、Blocked。证据引用见 [测试矩阵](FINAL_TEST_MATRIX.md)。

| 编号 | 优先级 | 问题 | 状态 | 验证依据 |
| --- | --- | --- | --- | --- |
| DATA-001 | P0 | 固定演示账号和密码哈希 | Verified | DAT-01 三角色实际实登以及 28 个 PBKDF2 哈希格式检查 |
| DATA-002 | P1 | 历史测试数据污染和环境隔离 | Verified | DAT-02 独立演示实例、回归实例及复本，净库测试标记检查 |
| DATA-003 | P1 | 动态数据、备份、恢复及财务一致性 | Verified | DAT-03 同日重跑新增 0、跨日新增 14，从备份恢复并核对记录和金额 |
| TIME-001 | P0 | 班次、锁座及数据库时钟 | Verified | API-03 UTC 实例的应用连接 +08:00，实际发船、到港和锁座过期 |
| TEST-001 | P0 | 角色、并发、支付、退票、改签、检票和报表 | Verified | API-01 至 API-05、DB-01、BIZ-01 |
| UI-001 | P1 | 窗口售票结果区利用率 | Verified | VIS-02 七个视口及窗口前后截图 |
| UI-002 | P1 | 浮动导航遮挡与滚动定位 | Verified | VIS-01、VIS-02 打开详情回到顶部，移动端标题、返回、进度条可见 |
| UI-003 | P1 | 规则斜纹玻璃边框 | Verified | 登录、窗口、浮动导航及船舱截图，MOT-01 装饰折射检查 |
| UI-004 | P2 | Hero、船舱与长文本 | Verified | VIS-02 1440×900 查询和首行班次，七视口船舱、真实多乘客表单和长名称 |
| UI-005 | P2 | 玻璃通透度、按钮、阴影、海洋背景 | Verified | 最终截图与 baseline/login.png 对照 |
| UI-006 | P2 | 浏览器站点图标 404 | Verified | 复现缺少 favicon，VIS-01 及 MOT-02 最终控制台无错误 |
| UI-007 | P1 | 窗口三列卡片时间断行、1366 宽度掉列 | Verified | VIS-02 Chromium 1366 实测三列及 1440/390 对照截图 |
| UI-008 | P1 | Firefox 滚动条占宽使 1366 视口的窗口工作区掉列 | Verified | VIS-03 Firefox 全部七个窗口网格、Chromium 座舱与跨角色回归 |
| MOTION-001 | P2 | 水面焦散、动态效果及降级 | Verified | MOT-01 至 MOT-04 及页面截图 |
| MOTION-002 | P2 | 通知列表进入和退出 | Verified | MOT-02 实际停航通知分页入场、离场及减少动画 |
| TEST-002 | P1 | 浏览器、三角色流程与七个视口 | Verified | VIS-01、VIS-02、BIZ-01、BIZ-02 |
| TEST-003 | P1 | 旧烟测平台和业务前提过期 | Verified | API-05，按任务书五分钟规则和既有航线保护通过 250 项 |
| TEST-004 | P2 | 订单浏览器回归中的打印窗口焦点 | Verified | BIZ-02 实际打印页打开、内容检查、返回原页及后续退改通过 |
| ENG-001 | P2 | 缺少可执行的类型检查入口 | Verified | 干净目录安装、单测、vue-tsc 和 Vite 生产构建全通过 |
| PERF-001 | P2 | 软件渲染与路由资源释放 | Verified | PERF-01 多轮 Chromium 测量、低动态工作台及 Canvas 清理结果 |
| PERF-002 | P2 | 硬件加速桌面帧率实测 | Blocked | 云端 Chromium 使用 SwiftShader 软件合成，执行器未暴露 GPU 设备 |
| DOC-001 | P3 | README、答辩流程及验收记录 | Verified | 启动命令与运行环境、测试矩阵、执行记录和答辩步骤对照 |
