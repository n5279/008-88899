# 本地服务模式

这个服务负责两类事情：

- 承载右侧预览页面
- 提供图片解析、图片下载、采集任务和任务状态接口

如果继续用 `file://` 直接打开页面，很多能力都无法执行，包括：

- 采集任务提交
- 任务状态轮询
- 京东商品页主图解析
- 图片中转下载

## 启动方式

运行：

`C:\Users\1427857\Documents\Codex\2026-05-14\google-chrome-skill-excel\start-local-service.cmd`

启动后打开：

`http://127.0.0.1:8787/`

如果服务启动失败，脚本窗口会停住，不会一闪而过。

## 当前接口

- `/api/health`
  返回服务状态

- `/api/runtime-capabilities`
  返回当前支持的执行模式

- `/api/jd-image?productUrl=...`
  从京东商品页源码里提取主图候选

- `/api/download-image?url=...`
  中转下载图片，减少浏览器直接跨域读取图片的限制

- `/api/collect?...`
  采集入口
  - `executionMode=html` 时，直接抓取目标网页摘要
  - `executionMode=chrome` 时，生成正式采集任务并返回任务编号

- `/api/collect-status?jobId=...`
  查询 Chrome 采集任务当前状态

- `/api/collect-result`
  由后续 Chrome 执行器回写任务结果

## 任务目录

Chrome 采集模式会把任务写到：

`C:\Users\1427857\Documents\Codex\2026-05-14\google-chrome-skill-excel\runtime\collection-jobs`

每个任务目录包含：

- `request.json`
- `status.json`
- `result.json`

## 当前限制

- 本地服务已经支持正式任务排队，但 Chrome 执行器还没有接通
- 所以 `Chrome 已登入网页优先` 模式目前会先排队任务，不会自动完成采集
- `本地页面直连` 模式可以直接运行
- 京东页面结构变化后，主图解析规则仍然可能需要调整
