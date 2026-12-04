# 海渡客运前端

先按[项目启动说明](../README.md)运行后端，然后在此目录执行：

```bash
npm ci
npm run dev
```

默认代理 `http://127.0.0.1:8080`。如后端使用其他端口，在启动 Vite 时设置环境变量 `FERRY_API`。

```bash
npm test
npm run typecheck
npm run build
```

正式构建输出到 `dist/`。部署时将同源 `/api/` 请求转发到后端。项目另有教学演示构建 `npm run build -- --mode demo --outDir dist-demo`，使用浏览器模拟数据。

- [设计系统使用说明](design-system/README.md)
- [UI 重构最终报告](docs/ui-refactor/UI_REFACTOR_FINAL_REPORT.md)

目录内的 Python 和浏览器验收脚本保留了原测试断言。部分脚本依赖本机端口、私有测试配置和 Playwright Core，请先检查脚本头部的运行条件。涉及下单、检票、退改签的脚本需连接专用测试库。
