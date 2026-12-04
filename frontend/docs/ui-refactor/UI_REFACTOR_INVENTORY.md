# 海渡客运前端功能与接口清单

## 审计入口与技术栈

- `ferry-web/` 是实际前端与 Git 根目录。`backend-review/` 是本地 Spring Boot/MyBatis 后端审阅副本，本表按其 Controller、DTO、Service 与 Mapper 对照。项目根目录的压缩包、数据库设计、原型预览与独立 Sites 教学演示不作为当前前端源码。已查看两侧 README、前端依赖和锁文件、启动与验收脚本、既有联调报告及 `docs/superpowers/plans/2026-12-03-taskbook-integration.md`。工作区未发现适用的 `AGENTS.md` 或同名重构文档。
- `main.ts` 安装 Vue 根组件和全局 `style.css`，`index.html` 提供唯一挂载点。技术栈为 Vue 3.5、TypeScript SFC、Vite 6 和 `@vitejs/plugin-vue` 5。原生表单、按钮、表格及 `confirm`/`prompt` 承担主要交互，Element Plus 2 用于 `ElMessage`，ECharts 6 由异步 `Reports.vue` 引入。没有 Bootstrap、Pinia、Vuex 或独立路由配置。`vue-router` 4 声明在依赖中，应用未安装或调用。
- 浏览器入口为 `/`，没有按模块变化的 URL、路由守卫或深链。`App.vue` 用 `ref`、`computed`、`watch` 和 `page`/`detail` 切换视图。`Manage.vue`、`CheckIn.vue`、`Reports.vue` 持有本页状态。路径形状的 `page` 值同时用于 API 分发。组件切换、重置筛选、清空选座与返回列表均有业务含义。
- `api.js` 是真实接口和文件下载入口。`demo.js` 仅在 Vite `demo` 模式分流，独立保留。`vite.config.ts` 代理 `/api/`，默认 8080，当前练习运行在 8082。`npm test` 运行 Node 自带测试，`npm run build` 运行 Vite 生产构建。

## 页面、组件与角色

下表中的标识是页内状态。角色菜单属于前端可见性，服务端通过 Bearer Token、角色注解及资源归属另行校验。

| 页内标识 | 组件和主要入口 | 前端角色 |
| --- | --- | --- |
| 未登录 | `App.vue` 登录、注册与切回登录、窗口乘客凭票查询停航退款、演示角色入口（仅 demo） | 未登录 |
| `/sailings` | `App.vue` 按出发港、到达港、日期查询，分页，查看余座和票价、班次详情、座位图、旅客表单、确认订单或窗口出票；改签从原订单到此选座，也可放弃 | 乘客、售票员、管理员；乘客与售票员登录默认页 |
| `/orders` | `App.vue` 按乘客姓名、班次号、日期、状态筛选和分页，详情展示票、状态、支付时间及退款信息；适用时模拟支付、取消、整单退、整单改、打印票 | 乘客本人、售票员本人窗口单、管理员全量 |
| `/tickets` | `App.vue` 我的船票，分页、详情、电子票、票面状态及二维码占位、打开打印版 | 乘客 |
| `/notices` | `App.vue` 消息分页、未读标记、标为已读 | 三角色 |
| `/auth/me` | `Manage.vue` 个人中心，资料详情、编辑姓名和手机号、验证原密码并修改密码 | 三角色 |
| `/check-ins` | `CheckIn.vue` 输入班次号，可按票号或订单号核验，逐票确认、查看统计与记录、分页；管理员通过单独按钮进入 | 售票员、管理员 |
| `/staff/reports/me` | `Reports.vue` 按日期看个人业绩及汇总 | 售票员 |
| `/admin/sailings` | `Manage.vue` 按航线、船舶、日期和在用/已归档筛选，分页、详情及座位状态、单次/批量排班、编辑、发布、取消、归档 | 管理员登录默认页 |
| `/admin/routes` | `Manage.vue` 航线名称与港口筛选、分页、详情及关联班次、新增、编辑、删除 | 管理员 |
| `/admin/vessels` | `Manage.vue` 船名筛选、分页、详情及座位、新增、编辑、删除 | 管理员 |
| `/admin/users` | `Manage.vue` 用户名/角色/姓名筛选、分页、详情、创建管理或售票账号、编辑、启停、重置密码、删除 | 管理员 |
| `/admin/reports` | `Reports.vue` 日期、航线和日/周/月筛选，摘要、趋势、11 个统计视图、低上座率标记、导出 Excel 和打印 | 管理员 |

## 请求、响应与异常处理

以下列出当前真实前端发起的请求。表内路径均省略 `/api`。分页参数为 `page`/`pageSize`，列表常用 `1`/`10`，管理班次和报表的下拉选项按 50 条翻页加载。`query` 去除空字符串和 null/undefined，保留 0、false 和中文并编码。JSON 统一读取 `{code,msg,data}`，仅 HTTP 成功且 `code === 1` 返回 `data`。列表形状通常为 `{total,records}`，字段名和数据类型保持原样。

- `api.js` 使用同域 `fetch`，设置 JSON Content-Type，按需附加由 `sessionStorage.ferry` 读取的 Bearer Token。HTTP 401 清除 Token 并派发 `expired`，App 清除用户及业务页面状态。403 等非成功 JSON 保留后端 `msg`，缺省用“请求失败”。非 JSON 报“服务暂不可用，请检查后端连接”。网络异常上抛，页面各自以 `ElMessage.error(e.message)` 展示。业务冲突和参数错误由后端判定，不能由样式或前端状态替换。
- `App`、`Manage`、`CheckIn` 的 `run` 管理各自忙碌状态，部分原生表单借禁用字段集防重操作。报表独立管理加载与图表释放。锁座失败恢复已选人员并重读余座，提前释放失败提示等候过期。原生确认取消时不发业务提交；文件请求由各入口单独展示失败。
- `download` 走带 Bearer 的 GET，读取 Blob，创建临时 URL，Excel 保存为 `运营报表.xlsx`，打印版新窗口打开，60 秒后释放 URL。HTTP 非成功提示“无法获取文件，请检查登录和数据范围”。这个分支不复用 `api` 的 JSON/`expired` 处理。
- 后端登录响应还包含 `id`、`username`、`realName`、`role`、`redirectPath`、`expiresAt`，现有前端只读取 `token`，再请求 `/auth/me` 取得当前角色。登录不发送后端可选 `rememberMe`。订单 DTO 可接受 `buyerId`，当前前端不发送。后端的普通查询 `/routes`、`/routes/{id}` 现无页面调用，不能与管理航线接口混淆。

### 账号与资料

| 方法与路径 | 当前前端输入 | 响应/绑定 |
| --- | --- | --- |
| POST `/auth/register` | JSON `username,password,realName,mobile,identityNo` | 创建用户 ID，前端成功后回登录并保留用户名 |
| POST `/auth/login` | JSON `username,password` | `token`，然后请求当前资料 |
| GET `/auth/me` | 登录初始化无查询，个人中心列表请求带分页，查看/编辑详情无查询 | 用户资料 `id,username,realName,mobile,identityNo,role,enabled`；导航使用 `role`，头部使用 `realName` |
| PUT `/auth/me` | JSON `realName,mobile` | 无业务数据，刷新资料 |
| PUT `/auth/me/password` | JSON `currentPassword,newPassword` | 无业务数据，按现有逻辑刷新页面 |
| POST `/auth/logout` | 无请求体；如有未下单乘客锁座，先尝试释放 | 无业务数据，清除本地会话和界面状态 |
| GET `/admin/users` / GET `/admin/users/{id}` | 列表 `username,role,realName` 与分页；详情 `id` | 分页或用户资料同上 |
| POST `/admin/users` / PUT `/admin/users/{id}` | 新增 `username,password,role,realName,mobile,identityNo`，角色选择禁用 `PASSENGER`；编辑 `realName,mobile,identityNo` | 新 ID／无业务数据 |
| PUT `/admin/users/{id}/password` | JSON `newPassword` | 无业务数据 |
| PUT `/admin/users/{id}/status` / DELETE `/admin/users/{id}` | 启停传查询 `enabled`，无请求体；删除经确认 | 无业务数据 |

### 班次、下单、订单、船票与通知

| 方法与路径 | 当前前端输入 | 响应/绑定 |
| --- | --- | --- |
| GET `/sailings` | `originPort,destinationPort,date` 及分页 | 分页班次，`id,routeName,originPort,destinationPort,departureAt,arrivalAt,vesselName,availableSeats,fare,status` 等 |
| GET `/sailings/{id}` | 班次 `id` | 班次详情加 `seats`，选座读取 `id,seatNo,status` |
| PUT `/sailings/{id}/hold` | JSON `seatIds`，空数组释放 | `seatIds,fare,totalAmount,expiresAt`，前端读取 `expiresAt` 倒计时 |
| POST `/orders` / POST `/counter/orders` | JSON `sailingId,passengers[]`；旅客项 `seatId,passengerName,identityNo,mobile`，窗口手机号可空 | 订单详情，前端用 `id` 跳转并重读详情 |
| GET `/orders` / GET `/orders/{id}` | 列表 `passengerName,sailingId,status,date` 及分页；详情订单 `id` | `id,orderNo,status,totalAmount,paymentDeadline,paidAt` 与班次展示信息；详情 `tickets[]` 包含 `passengerName,ticketNo,seatNo,travelStatus,status,mobile,identityNo,refundAmount,fee,refundReason,refundedAt` 等 |
| POST `/orders/{id}/pay` / POST `/orders/{id}/cancel` | 无请求体，经确认 | 支付返回订单详情，取消无业务数据；前端随后重读详情和列表 |
| POST `/orders/{id}/refund` / POST `/counter/orders/{id}/refund` | JSON `reason`，售票员走 `/counter`，其他角色走普通订单路径 | 订单详情，前端随后重读详情与列表回显退款与手续费 |
| POST `/orders/{id}/exchange` | JSON `sailingId,seatIds`，按原票顺序 | 新订单详情附带 `fareDifference`；用新订单 `id` 跳转和重读 |
| GET `/tickets` / GET `/tickets/{ticketNo}` | 列表分页，详情用 `ticketNo`，不是 `id` | 分页或票详情，读取 `originPort,destinationPort,sailingNo,passengerName,seatNo,fare,ticketNo,travelStatus,checkedAt` 等；二维码是占位 |
| GET `/tickets/{ticketNo}/print` | `ticketNo`，用于电子票和符合打印状态的订单票 | HTML Blob，按票的归属和状态校验 |
| GET `/notices` / PUT `/notices/{id}/read` | 通知分页；已读用通知 `id`、无请求体 | 列表读 `id,message,createdAt,readAt`；标记成功后重查 |
| POST `/notices/ticket-lookup` | JSON `ticketNo,identityNo`，公开入口 | 读取 `message,refundAmount,refundedAt`；成功后清除证件输入 |

### 检票与统计

| 方法与路径 | 当前前端输入 | 响应/绑定 |
| --- | --- | --- |
| GET `/check-ins/statistics` | `sailingId` | `soldCount,checkedCount,uncheckedCount`；后端另返回 `historicalCheckedCount,validTicketCount` |
| GET `/check-ins` | `sailingId` 及分页 | 检票记录 `checkedAt,passengerName,seatNo,ticketNo,inspectorName` 等 |
| GET `/check-ins/lookup` | `sailingId,number`；票号或订单号去首尾空白，空时不请求 | 候选票数组，读取 `passengerName,seatNo,ticketNo,reason,eligible` |
| POST `/check-ins` | JSON `sailingId`（转数字）、`ticketNo`，逐票确认 | 更新后的船票，前端显示成功并重新按统计、记录、候选票顺序查读 |
| GET `/admin/reports` | `startDate,endDate,period,routeId`，周期默认 `DAY`，支持 `WEEK,MONTH` | `summary,dailySales,incomeTrend,routes,sailings,vesselTypes,occupancy,routeOccupancy,timeOccupancy,refundReasons,refundRate,staff`。见下文 |
| GET `/admin/reports/export` / GET `/admin/reports/print` | 沿用最近成功查询的完整查询字符串，而非未应用的表单值 | Excel Blob / HTML Blob |
| GET `/staff/reports/me` | `startDate,endDate` | `staffId,startDate,endDate,totals`，页面读取 `totals` |

报表读取 `summary[0]` 动态展示指标，曲线读取 `incomeTrend[].periodStart/netIncome`，其余面板按选中分组的首行键渲染原有表头和整行数据。字段包括 `soldCount,refundCount,saleAmount,refundAmount,changeAmount,netIncome,grossIncome,day,periodStart,routeId,routeName,incomeSharePct,sailingId,sailingNo,departureAt,arrivalAt,exchangeInCount,exchangeOutCount,vesselType,vesselId,fare,totalSeats,availableSeats,heldSeats,soldSeats,occupancyPct,lowOccupancy,timeBand,sailingCount,reason,cohortSold,cohortRefunded,refundRatePct,staffId,realName`，具体分组由后端决定。班次上座率小于 50% 的行高亮，图表和导出沿用接口规则。

### 基础资料与排班

| 方法与路径 | 当前前端输入 | 响应/绑定 |
| --- | --- | --- |
| GET `/admin/routes` / GET `/admin/routes/{id}` | 列表 `name,originPort,destinationPort` + 分页；排班/报表下拉用 `pageSize=50` 翻页；详情用 `id` | 分页或航线对象 `id,name,originPort,destinationPort,durationMinutes,description`；详情含 `sailings` |
| POST `/admin/routes` / PUT `/admin/routes/{id}` / DELETE `/admin/routes/{id}` | JSON `name,originPort,destinationPort,durationMinutes,description`；删除无请求体并确认 | ID（保存）或无业务数据（删除） |
| GET `/admin/vessels` / GET `/admin/vessels/{id}` | 列表 `name` + 分页；排班下拉用 `pageSize=50` 翻页；详情用 `id` | 分页或船舶对象 `id,name,vesselType,capacity,description`；详情含 `seats` |
| POST `/admin/vessels` / PUT `/admin/vessels/{id}` / DELETE `/admin/vessels/{id}` | JSON `name,vesselType,capacity,description`；删除无请求体并确认 | ID（保存）或无业务数据（删除） |
| GET `/admin/sailings` / GET `/admin/sailings/{id}` | 列表 `routeId,vesselId,date,archived` + 分页，`archived` 明确为 `false` 或 `true`；详情用 `id` | 分页或班次字段，含 `id,sailingNo,routeId,vesselId,routeName,vesselName,departureAt,arrivalAt,fare,status`、座位计数字段及详情 `seats` |
| POST `/admin/sailings` / PUT `/admin/sailings/{id}` | JSON `routeId,vesselId,departureAt,fare`，时间补秒 | 班次 ID |
| POST `/admin/sailings/batch` | JSON `routeId,vesselId,startDate,endDate,departureTime,fare`，时间补秒 | 新班次 ID 数组 |
| POST `/admin/sailings/{id}/publish` / POST `/admin/sailings/{id}/cancel` / DELETE `/admin/sailings/{id}` | 路径 `id`；确认后请求，无请求体 | 无业务数据并重读列表。DELETE 是归档；取消确认包含自动退款提示 |

## 核心业务流程与界面不变量

| 流程 | 操作顺序与关键行为 |
| --- | --- |
| 登录和退出 | 公开页校验必填。登录保存 Token 后取用户资料，再打开该角色的首项。带会话刷新时重新取资料。退出先释放未下单座位，再请求退出并清状态；401 走全局过期事件。 |
| 查询、选座及锁座 | 乘客查询→查看班次→选/撤座触发 PUT（空数组释放）。按服务端 `expiresAt` 使用当地时间显示倒计时。最多五座，售出和锁定座不可点。返回、切页、退出时按当前条件释放。窗口与改签选座不走乘客提前锁座 PUT。 |
| 下单、出票与支付 | 选座后填姓名、证件、手机号，窗口手机号可空。提交前确认班次、座位、旅客资料和总额。乘客锁座倒计时失效则先续锁再下单；窗口独立出票。跳订单详情，待付款显示 `paymentDeadline`、模拟支付及取消；倒计时到零禁付并约在 1.2 秒、6.5 秒后重读，显示服务端状态。练习库的 5 分钟/5 分钟/5 张为既有策略。 |
| 退票与改签 | 订单为 `PAID` 且无已检票时开放相应按钮，售票员不能改签。退票选择原因或填写其他，取消/空原因不提交。业务由后端判定，发船前不足两小时收 20%，精确边界沿用后端。改签回班次页按原票顺序为所有人选择新座，确认差额，并遵守同航线、发船前至少一小时、未检票等后端校验。 |
| 检票与电子票 | 输入正数班次 ID，可选填票号/订单号。依次取统计、记录及候选票；仅 `eligible` 可确认。逐张检票，重查状态；跨班、重复、未付、过期、退改受后端判断。保留船票、二维码占位和打印。 |
| 资料与排班 | 表单保留原生 `required`、类型和票价 `step=0.01`，描述可空。账号新增与编辑字段不同；批量表单与普通班次字段不同。草稿可发布，草稿/已发布/售票中可申请取消，归档由后端校验。航线、船舶和班次编辑保护及历史保留以原后端判定为准。 |
| 停航消息与财务 | 管理员取消班次触发原有后端退款，登录用户看通知并标为已读，窗口乘客凭票和证件查。报表按日期/周期/航线查询，保留图表和表格，导出与打印使用已应用筛选。 |

上述流程包含源码梳理和既有联调覆盖；本阶段重新运行范围见 [进度与证据](UI_REFACTOR_PROGRESS.md)。
