# 电商竞品采集工作台

这个目录现在包含三部分：

- Codex skill 定义
- 本地预览程序
- 本地任务服务

## 目录结构

- `preview/`
  前端页面
  - `index.html` 页面壳
  - `styles.css` 样式
  - `app.js` 页面逻辑
  - `seed-records.js` 初始种子数据

- `server/`
  本地服务
  - `local-server.mjs`

- `runtime/`
  运行时任务目录
  - `collection-jobs/`

- `output/`
  导出结果

## 运行方式

运行：

`C:\Users\1427857\Documents\Codex\2026-05-14\google-chrome-skill-excel\start-local-service.cmd`

打开：

`http://127.0.0.1:8787/`

## 当前执行模式

### 1. Chrome 已登入网页优先

适用于：

- 已经在 Chrome 中打开了目标页面
- 后续需要接入真实 Chrome 自动化

当前状态：

- 已支持创建正式采集任务
- 已支持页面轮询任务状态
- 还未接通自动执行器

### 2. 本地页面直连

适用于：

- 先验证页面结构
- 快速获取网页摘要
- 不依赖 Chrome 登录态

当前状态：

- 可直接执行

## 主图处理

当前支持：

- 从商品页源码提取京东主图候选
- 下载并回填主图
- 保存主图补录状态到本地缓存

## 说明

这套程序已经从单文件原型拆成独立前端结构，后续继续接 Chrome 执行器时，不需要再改动页面骨架。
