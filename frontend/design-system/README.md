# Ocean Liquid Glass 组件使用说明

从 `design-system/index.ts` 按需导入组件，例如 `import { GlassPanel, GlassButton } from './design-system'`。真实页面现阶段通过全局样式接入主题基础和消息外观。后续模块应使用 `--ocean-*` 变量、玻璃材质类与现有组件，逐页迁移业务 UI。各颜色、圆角、间距、阴影、模糊及动效时长的来源为 `ocean.css`。

从 `ferry-web` 运行 `npm run dev`，打开终端所示端口的 `/design-system/preview/`。组件预览无业务请求，使用独立开发入口，生产构建只打包应用入口。

| 组件 | 接入方式 |
| --- | --- |
| `GlassPanel`, `GlassCard` | `material="standard\|dense\|float"`。Panel 支持使用 `as` 指定语义标签；Card 的 `elevated` 开启悬浮反馈。 |
| `GlassButton` | `variant="primary\|secondary\|transparent\|danger"`，默认原生 `type="button"`，表单提交显式传 `type="submit"`。支持原生事件、`disabled`、`loading`、`icon` 插槽。 |
| `GlassInput`, `GlassSelect`, `GlassDatePicker` | 使用 `v-model`、原生标签与验证属性。`error` 用来展示调用方已有的错误。Select 的 `<option>` 由调用方提供。DatePicker 支持 `date/time/datetime-local`，返回原生控件的值。 |
| `GlassTabs` | `tabs` 接收稳定且唯一的 `{ id, label, disabled? }`，`v-model` 接收活动 ID，按 `panel-<id>` 插槽提供内容。键盘支持方向键、Home 与 End。 |
| `GlassModal`, `GlassDrawer`, `GlassConfirmDialog` | `v-model` 控制可见性，`title` 用于可访问名称。Modal 与 Drawer 支持 `actions` 插槽。ConfirmDialog 发出 `confirm` 或 `cancel`，调用方接管业务提交与取消。原生弹层隔离背景键盘焦点并在关闭时恢复触发控件焦点。 |
| `GlassTable` | 提供 `label` 与原生 `thead/tbody` 等表格结构，窄屏横向滚动位于表格内。 |
| `GlassBadge`, `GlassEmptyState`, `GlassSkeleton` | Badge 的 `tone` 配合明确的状态文字；EmptyState 提供标题、说明和可选操作；Skeleton 用 `lines` 与 `label` 描述加载占位。 |
| `GlassTooltip`, `GlassToast` | Tooltip 使用 `text`，把作用域插槽的 `describedBy` 绑定给触发控件的 `aria-describedby`，贴右侧时可用 `align="end"`。Toast 沿用 `ElMessage` 的方法与配置。 |
| `GlassPagination`, `GlassProgress` | Pagination 使用 `v-model` 页码、`total` 与 `pageSize`，数据请求由调用方处理。Progress 用 `value`、`max` 与 `label` 表达实际进度，`variant="bar\|ring"` 控制外形。 |

图标复用 `@element-plus/icons-vue` 的线性图标，使用 `ocean-icon` 对齐。装饰图标加 `aria-hidden="true"`，功能按钮保留文字或提供可访问名称，危险或重要操作保留可见文字。金额、时间、倒计时和统计数字用 `ocean-numeric` 启用等宽数字特性。后续若替换业务控件，需要保持已有标签、原生校验、确认取消分支与 API 调用时机。

浏览器检查使用 Playwright Core，可通过 `GLASS_PREVIEW_URL` 指定运行中的开发预览，并通过 `CHROMIUM_EXECUTABLE` 指定已有 Chromium。准备浏览器依赖后运行 `node design-system/preview/check.cjs`。

## 场景与动效接入

在应用根部保留一个 `OceanScene` 和一个 `OceanOptics`。切换 `mode` 调节背景和焦散强度。`installOceanMotion()` 注册共享指针、波纹与布局监听，应用卸载时调用它返回的清理函数。`data-ocean-light` 开启表面跟随高光，`data-ocean-refraction` 将 SVG 位移应用到装饰轮廓，`data-ocean-magnetic` 只移动按钮装饰层，`data-ocean-ripple` 用于其它原生按钮的水波。 `data-ocean-stagger` 标记错峰进入的行、卡片或指标，`data-ocean-nav` 配合 `.ocean-nav-marker` 追踪当前 `.primary` 导航项。

在 Vue DOM 更新前用 `captureOceanView()` 记录 `data-ocean-viewport` 及相同 `data-ocean-shared` 对应的布局框，在 DOM 更新后用 `showOceanView()` 执行独立于业务状态的过渡。会话、网络请求、表单挂载与确认操作仍由业务代码控制。动效参数来自 `ocean.css`，Canvas 资源由 `OceanScene` 管理。组件和业务动效分别由 `preview/check.cjs` 和 `preview/scene-check.cjs` 验证。

## 应用框架

`layout/AppShell.vue` 接收由应用提供的 `entries`、`active`、`title`、`roleLabel`、`name` 与 `passenger`。布局只负责菜单呈现、选中动画、侧栏折叠、窄屏抽屉和账号菜单。导航及退出通过 `select` 和 `logout` 事件交回应用。不要从 `layout/navigation.ts` 的图标或分组表生成业务入口。

`layout/PageContainer.vue` 作为唯一业务 `main`，提供 `standard`、`wide`、`booking`、`bento`、`immersive`、`login` 六种布局和可选标题。购票在适合的宽度使用 `.booking-columns`，报表用指标网格展示实际响应，可用 `.page-bento` 放置新的展示网格。桌面工作台使用可用宽度，长表仍在原表格区域内横向滚动。`layout-check.cjs` 使用现有练习账号验收角色菜单、侧栏、缩放及登录退出，避免为布局测试创建订单或账号。

## 认证界面

`layout/OceanBrand.vue` 是公共入口和应用导航共享的海浪标识。`auth/AuthField.vue` 封装 `GlassInput` 的标签、图标和密码显示，仍以原生 `required` 校验及 `v-model` 提交。认证表单在原 `sign` 调用外显示等待状态和后端错误，角色与令牌仍由现有应用逻辑处理。`auth-check.cjs` 支持在已确认隔离的本机练习库用 `OCEAN_AUTH_ALLOW_REGISTRATION=1` 启用真实注册验证，该检查会保留一条虚构测试用户记录。
