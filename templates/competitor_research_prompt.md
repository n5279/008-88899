# 竞品抓取提示模板

把下面模板里的内容替换掉，直接发给 Codex 即可：

```text
使用 ecommerce-competitor-research，打开 Google Chrome，
目标平台是【平台名称或网址】，
自动搜索这些关键词：【关键词1】、【关键词2】、【关键词3】，
每个关键词抓取前【页数】页结果，
批量提取以下字段：【字段1】、【字段2】、【字段3】、【字段4】、【字段5】，
如果结果页没有完整字段，就补充打开商品详情页提取，
最后把数据整理成标准化 JSON，并导出到 Excel，
保存到：
C:\Users\1427857\Documents\Codex\2026-05-14\google-chrome-skill-excel\output

用途是：竞品分析 / 市场调研 / 选品参考
```

## 快速示例 1

```text
使用 ecommerce-competitor-research，打开 Google Chrome，
目标平台是 1688，
自动搜索这些关键词：portable blender、usb juicer cup、mini smoothie maker，
每个关键词抓取前 3 页结果，
批量提取以下字段：标题、价格、销量、店铺名、商品链接、主图链接，
最后把数据整理成标准化 JSON，并导出到 Excel。
```

## 快速示例 2

```text
使用 ecommerce-competitor-research，打开 Google Chrome，
目标平台是淘宝，
自动搜索这些关键词：露营灯、户外氛围灯、帐篷串灯，
每个关键词抓取前 5 页结果，
批量提取以下字段：标题、价格、付款人数、店铺名、券后价、商品链接，
最后导出成 Excel，方便做市场调研和选品参考。
```

