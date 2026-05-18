import { seedRecords } from "./seed-records.js";

const STORAGE_KEY = "competitor-dashboard-records";
const IMPORT_STORAGE_KEY = "competitor-dashboard-imported-records";
const BASELINE_STORAGE_KEY = "competitor-dashboard-baseline-records";
const DEFAULT_RUN_SUMMARY = "尚未发起采集任务。完成筛选条件后，点击“开始搜索”。";
const DEFAULT_CONFIG = {
  targetUrl: "",
  executionMode: "html",
  platform: "京东",
  keyword: "顾家",
  secondaryKeyword: "",
  scope: "前 2 页",
  limit: 50
};

const QUICK_TAGS = [
  { id: "all", label: "全部商品" },
  { id: "priced", label: "已补价格" },
  { id: "functional", label: "功能型沙发" },
  { id: "leather", label: "皮质相关" },
  { id: "high-priority", label: "高优先补抓" }
];

const serviceMode = location.protocol === "http:" || location.protocol === "https:";

const state = {
  config: { ...DEFAULT_CONFIG },
  imageTargetUrl: "",
  query: "",
  page: "all",
  store: "all",
  priceStatus: "all",
  quickTag: "all",
  selectedId: 0,
  activeJobId: "",
  jobPollTimer: null,
  run: {
    started: false,
    status: "idle",
    startedAt: "",
    summary: DEFAULT_RUN_SUMMARY
  }
};

const CLEAN_DEFAULT_RUN_SUMMARY = "尚未发起采集任务。完成筛选条件后，点击“开始搜索”。";
state.config.platform = "京东";
state.config.keyword = "顾家";
state.config.scope = "前 2 页";
state.run.summary = CLEAN_DEFAULT_RUN_SUMMARY;
QUICK_TAGS[0].label = "全部商品";
QUICK_TAGS[1].label = "已补价格";
QUICK_TAGS[2].label = "功能型商品";
QUICK_TAGS[3].label = "皮质相关";
QUICK_TAGS[4].label = "高优先补抓";

const els = getElements();
const records = buildRecords();
state.selectedId = records[0]?.id ?? 0;

function getElements() {
  return {
    heroMeta: document.getElementById("heroMeta"),
    statGrid: document.getElementById("statGrid"),
    targetUrlInput: document.getElementById("targetUrlInput"),
    executionModeInput: document.getElementById("executionModeInput"),
    productPageUrlInput: document.getElementById("productPageUrlInput"),
    locateProductUrl: document.getElementById("locateProductUrl"),
    clearProductTarget: document.getElementById("clearProductTarget"),
    productTargetStatus: document.getElementById("productTargetStatus"),
    platformInput: document.getElementById("platformInput"),
    keywordInput: document.getElementById("keywordInput"),
    secondaryKeywordInput: document.getElementById("secondaryKeywordInput"),
    scopeInput: document.getElementById("scopeInput"),
    limitInput: document.getElementById("limitInput"),
    keywordSearch: document.getElementById("keywordSearch"),
    pageFilter: document.getElementById("pageFilter"),
    storeFilter: document.getElementById("storeFilter"),
    priceFilter: document.getElementById("priceFilter"),
    quickTags: document.getElementById("quickTags"),
    legend: document.getElementById("legend"),
    pipelineMeta: document.getElementById("pipelineMeta"),
    healthGrid: document.getElementById("healthGrid"),
    storeList: document.getElementById("storeList"),
    completenessBars: document.getElementById("completenessBars"),
    insightList: document.getElementById("insightList"),
    detailInspector: document.getElementById("detailInspector"),
    backlogList: document.getElementById("backlogList"),
    cards: document.getElementById("cards"),
    tableBody: document.getElementById("tableBody"),
    applyConfig: document.getElementById("applyConfig"),
    startSearch: document.getElementById("startSearch"),
    runStatus: document.getElementById("runStatus"),
    exportCsv: document.getElementById("exportCsv"),
    importExternalData: document.getElementById("importExternalData"),
    importDropzone: document.getElementById("importDropzone"),
    externalDataFile: document.getElementById("externalDataFile"),
    externalImportStatus: document.getElementById("externalImportStatus"),
    clearExternalImportedDataTop: document.getElementById("clearExternalImportedDataTop"),
    clearExternalImportedData: document.getElementById("clearExternalImportedData"),
    resetProductTable: document.getElementById("resetProductTable"),
    resetFilters: document.getElementById("resetFilters"),
    cardCount: document.getElementById("cardCount"),
    tableCount: document.getElementById("tableCount")
  };
}

function buildRecords() {
  const persisted = loadPersisted();
  const imported = loadImportedRecords();
  const base = loadBaselineRecords().map(item => ({ ...item, ...(persisted[item.product_url] || {}) }));
  return applyImportedSupplements(base, imported).map((item, index) => computeDerived(item, index));
}

function stripExternalMetadata(item) {
  const cleaned = { ...(item || {}) };
  delete cleaned.external_imported;
  delete cleaned.external_source_name;
  return cleaned;
}

function sanitizeBaselineRecords(items) {
  return (Array.isArray(items) ? items : [])
    .filter(item => item && !item.external_imported)
    .map(item => stripExternalMetadata(item));
}

function loadBaselineRecords() {
  try {
    const stored = JSON.parse(localStorage.getItem(BASELINE_STORAGE_KEY) || "null");
    if (Array.isArray(stored) && stored.length) {
      const sanitized = sanitizeBaselineRecords(stored);
      if (sanitized.length !== stored.length || stored.some(item => item?.external_imported)) {
        saveBaselineRecords(sanitized);
      }
      return sanitized;
    }
  } catch {}
  return sanitizeBaselineRecords(seedRecords.map(item => ({ ...item })));
}

function saveBaselineRecords(items) {
  localStorage.setItem(BASELINE_STORAGE_KEY, JSON.stringify(sanitizeBaselineRecords(items)));
}

function loadImportedRecords() {
  try {
    return JSON.parse(localStorage.getItem(IMPORT_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveImportedRecords(items) {
  localStorage.setItem(IMPORT_STORAGE_KEY, JSON.stringify(items));
}

function clearImportedRecords() {
  localStorage.removeItem(IMPORT_STORAGE_KEY);
}

function normalizeExternalRecord(item, fileName = "外部资料") {
  const row = item || {};
  return {
    platform: row.platform ?? row["平台"] ?? "",
    keyword: row.keyword ?? row["关键词"] ?? "",
    product_title: row.product_title ?? row.title ?? row["商品名称"] ?? row["标题"] ?? "",
    brand: row.brand ?? row["品牌"] ?? "",
    shop_name: row.shop_name ?? row.shop ?? row["店铺"] ?? "",
    price: row.price ?? row["当前价格"] ?? row["价格"] ?? "",
    discount_price:
      row.discount_price ??
      row["优惠后价格"] ??
      row.price ??
      row["当前价格"] ??
      row["价格"] ??
      "",
    original_price:
      row.original_price ??
      row["优惠前价格"] ??
      "",
    price_source: row.price_source ?? row["价格来源"] ?? "外部导入资料",
    image_source: row.image_source ?? row["主图来源"] ?? "外部导入资料",
    source_confidence: row.source_confidence ?? row["置信度"] ?? "中",
    capture_method: row.capture_method ?? row["采集方式"] ?? "外部资料补充",
    main_image_hint: row.main_image_hint ?? row["主图备注"] ?? row["主图状态"] ?? "",
    main_image_url: row.main_image_url ?? row["主图"] ?? row["主图链接"] ?? "",
    image_downloaded: false,
    image_download_name: "",
    image_downloaded_at: "",
    material: row.material ?? row["材质"] ?? "",
    color: row.color ?? row["颜色"] ?? "",
    size: row.size ?? row["尺寸"] ?? "",
    function: row.function ?? row["功能"] ?? "",
    product_url: row.product_url ?? row.url ?? row["商品链接"] ?? row["网址"] ?? "",
    page_number: String(row.page_number ?? row["页码"] ?? ""),
    rank_on_page: String(row.rank_on_page ?? row["页内排名"] ?? row["排名"] ?? ""),
    notes: row.notes ?? row["备注"] ?? `来自外部文件：${fileName}`,
    first_discovered_at: row.first_discovered_at ?? row["首次发现时间"] ?? "",
    last_updated_at: row.last_updated_at ?? row["最后更新时间"] ?? "",
    external_imported: true,
    external_source_name: fileName
  };
}

function mergeRecordData(base, incoming) {
  const merged = { ...base };
  for (const [key, value] of Object.entries(incoming)) {
    if (value !== "" && value !== null && value !== undefined) {
      merged[key] = value;
    }
  }
  if (incoming.external_imported) {
    merged.external_imported = true;
    merged.external_source_name = incoming.external_source_name || merged.external_source_name || "外部资料";
  }
  return merged;
}

function applyImportedSupplements_legacyDup(baseRecords, importedRecords) {
  const merged = baseRecords.map(item => ({ ...item }));

  for (const incoming of importedRecords) {
    const normalizedIncoming = normalizeExternalRecord(incoming, incoming.external_source_name || "外部资料");
    normalizedIncoming.original_price =
      incoming?.original_price ??
      incoming?.["优惠前价格"] ??
      normalizedIncoming.original_price ??
      "";
    normalizedIncoming.specification =
      incoming?.specification ??
      incoming?.["组合/规格"] ??
      normalizedIncoming.specification ??
      "";
    normalizedIncoming.original_title =
      incoming?.original_title ??
      incoming?.["原始标题"] ??
      normalizedIncoming.original_title ??
      "";
    const existingIndex = findAlignedRecordIndex(merged, normalizedIncoming);

    if (existingIndex >= 0) {
      merged[existingIndex] = mergeRecordData(merged[existingIndex], normalizedIncoming);
    } else {
      merged.push(normalizedIncoming);
    }
  }

  return merged;
}

function replaceRecords(items, options = {}) {
  const { saveBaseline = false } = options;
  const persisted = loadPersisted();
  const imported = loadImportedRecords();
  const baseItems = items.map(item => ({ ...item }));
  if (saveBaseline) {
    saveBaselineRecords(baseItems);
  }
  const merged = applyImportedSupplements(
    baseItems.map(item => ({ ...item, ...(persisted[item.product_url] || {}) })),
    imported
  );
  const next = merged.map((item, index) => computeDerived(item, index));
  records.splice(0, records.length, ...next);
  state.selectedId = records[0]?.id ?? 0;
  refreshFilterOptions();
}

function normalizeUrl(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

function extractSkuFromUrl(url) {
  const match = String(url || "").match(/item\.jd\.com\/(\d+)\.html/i);
  return match?.[1] || "";
}

function normalizeTitleKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\(.*?\)|（.*?）/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(guka|kuka|jd|京东|自营|旗舰店)\b/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findAlignedRecordIndex(items, candidate) {
  const incomingUrl = normalizeUrl(candidate.product_url);
  const incomingSku = extractSkuFromUrl(incomingUrl);
  const incomingTitle = normalizeTitleKey(candidate.product_title);

  return items.findIndex(item => {
    const currentUrl = normalizeUrl(item.product_url);
    const currentSku = extractSkuFromUrl(currentUrl);
    const currentTitle = normalizeTitleKey(item.product_title);

    if (incomingUrl && currentUrl && incomingUrl === currentUrl) return true;
    if (incomingSku && currentSku && incomingSku === currentSku) return true;
    if (incomingTitle && currentTitle) {
      if (incomingTitle === currentTitle) return true;
      if (incomingTitle.length >= 12 && currentTitle.includes(incomingTitle)) return true;
      if (currentTitle.length >= 12 && incomingTitle.includes(currentTitle)) return true;
    }

    return false;
  });
}

function parsePrice(value) {
  const numeric = Number(String(value || "").replace(/[^\d.]/g, ""));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function formatPrice(value) {
  const numeric = parsePrice(value);
  return numeric ? `¥${numeric.toLocaleString("zh-CN")}` : "";
}

function computeDerived(item, index) {
  const missingPrice = !item.price;
  const missingImage = !item.main_image_url;
  const missingCount = ["price", "main_image_url", "color", "size", "function"].filter(key => !item[key]).length;
  const priorityScore = (missingPrice ? 42 : 0) + (missingImage ? 28 : 0) + (item.page_number === "1" ? 10 : 0) + Math.max(0, 16 - missingCount * 2);
  const enrichmentStatus =
    item.price && item.main_image_url ? "已完整补强" : item.price || item.main_image_url || item.main_image_hint ? "部分补强" : "待增强抓取";

  return {
    ...item,
    id: typeof item.id === "number" ? item.id : index,
    missingPrice,
    missingImage,
    missingCount,
    priorityScore,
    enrichmentStatus,
    external_imported: Boolean(item.external_imported),
    external_source_name: item.external_source_name || ""
  };
}

function loadPersisted() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function persistRecords() {
  const payload = records.reduce((accumulator, item) => {
    accumulator[item.product_url] = {
      main_image_url: item.main_image_url || "",
      main_image_hint: item.main_image_hint || "",
      image_source: item.image_source || "",
      source_confidence: item.source_confidence || "",
      image_downloaded: item.image_downloaded || false,
      image_download_name: item.image_download_name || "",
      image_downloaded_at: item.image_downloaded_at || ""
    };
    return accumulator;
  }, {});

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function findRecordByProductUrl(url) {
  const normalized = normalizeUrl(url);
  if (!normalized) return null;
  return (
    records.find(item => {
      const candidate = normalizeUrl(item.product_url);
      return candidate === normalized || candidate.includes(normalized) || normalized.includes(candidate);
    }) || null
  );
}

function uniqueValues(key) {
  return [...new Set(records.map(item => item[key]).filter(Boolean))];
}

function refreshFilterOptions() {
  const previousPage = state.page;
  const previousStore = state.store;
  els.pageFilter.innerHTML = `<option value="all">全部页码</option>`;
  els.storeFilter.innerHTML = `<option value="all">全部店铺</option>`;
  fillSelect(els.pageFilter, uniqueValues("page_number"));
  fillSelect(els.storeFilter, uniqueValues("shop_name"));

  if ([...els.pageFilter.options].some(option => option.value === previousPage)) {
    els.pageFilter.value = previousPage;
  } else {
    state.page = "all";
    els.pageFilter.value = "all";
  }

  if ([...els.storeFilter.options].some(option => option.value === previousStore)) {
    els.storeFilter.value = previousStore;
  } else {
    state.store = "all";
    els.storeFilter.value = "all";
  }
}

function applyCleanCopyOverrides() {
  document.title = "敏华AI竞品增强看板v1.0";
  document.querySelector("h1").textContent = "敏华AI竞品增强看板v1.0";
  document.querySelector(".subcopy").textContent = "针对特定平台与品牌采集相关商品资料并集中整理。";
  els.clearExternalImportedData && (els.clearExternalImportedData.textContent = "清除外部资料补充");
  els.resetProductTable && (els.resetProductTable.textContent = "重置产品明细表");

  if (!state.imageTargetUrl) {
    els.productTargetStatus.textContent = "还没有指定主图回填对象。建议先输入商品页网址，再定向回填主图。";
    return;
  }

  const matched = findRecordByProductUrl(state.imageTargetUrl);
  els.productTargetStatus.innerHTML = matched
    ? `已锁定主图回填对象：<strong>${matched.product_title}</strong><br>${matched.product_url}`
    : `已记录目标网址，但当前结果里还没有匹配到对应商品：<br>${state.imageTargetUrl}`;
}

function fillSelect(select, values) {
  values.forEach(value => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
}

function updatePageCopy() {
  document.title = "敏华AI竞品增强看板v1.0";
  document.querySelector("h1").textContent = "敏华AI竞品增强看板v1.0";
  document.querySelector(".subcopy").textContent = "针对特定平台与品牌采集相关商品资料进行统整。";
}

function applyConfigFromInputs() {
  state.config.targetUrl = els.targetUrlInput.value.trim();
  state.config.executionMode = els.executionModeInput.value || DEFAULT_CONFIG.executionMode;
  state.config.platform = els.platformInput.value.trim() || "未填写平台";
  state.config.keyword = els.keywordInput.value.trim() || "未填写关键词";
  state.config.secondaryKeyword = els.secondaryKeywordInput.value.trim();
  state.config.scope = els.scopeInput.value.trim() || "未填写范围";
  state.config.limit = Math.max(1, Number(els.limitInput.value) || DEFAULT_CONFIG.limit);
}

function syncInputsFromState() {
  els.targetUrlInput.value = state.config.targetUrl;
  els.executionModeInput.value = state.config.executionMode;
  els.productPageUrlInput.value = state.imageTargetUrl;
  els.platformInput.value = state.config.platform;
  els.keywordInput.value = state.config.keyword;
  els.secondaryKeywordInput.value = state.config.secondaryKeyword;
  els.scopeInput.value = state.config.scope;
  els.limitInput.value = state.config.limit;
}

function buildHeroMeta() {
  const items = [
    `目标网址：${state.config.targetUrl ? "已指定" : "未填写"}`,
    `执行模式：${state.config.executionMode === "chrome" ? "Chrome 已登入网页" : "本地页面直连"}`,
    `主图回填对象：${state.imageTargetUrl ? "已锁定" : "未指定"}`,
    `平台：${state.config.platform || "未填写"}`,
    `关键词：${state.config.keyword || "未填写"}`,
    `副关键词：${state.config.secondaryKeyword || "未填写"}`,
    `抓取范围：${state.config.scope || "未填写"}`,
    `单次采集数量：${state.config.limit || DEFAULT_CONFIG.limit} 条`,
    `当前记录：${records.length} 条`,
    `价格已补：${records.filter(item => item.price).length} 条`
  ];

  els.heroMeta.innerHTML = items.map(item => `<span class="meta-pill">${item}</span>`).join("");
}

function buildQuickTags() {
  els.quickTags.innerHTML = QUICK_TAGS.map(tag => {
    const activeClass = state.quickTag === tag.id ? " active" : "";
    return `<button type="button" class="tag${activeClass}" data-tag="${tag.id}">${tag.label}</button>`;
  }).join("");

  els.quickTags.querySelectorAll(".tag").forEach(button => {
    button.addEventListener("click", () => {
      state.quickTag = button.dataset.tag;
      buildQuickTags();
      render();
    });
  });
}

function buildLegend() {
  const items = [
    ["价格已补", `${records.filter(item => item.price).length} 条`],
    ["价格待补", `${records.filter(item => item.missingPrice).length} 条`],
    ["主图待补", `${records.filter(item => item.missingImage).length} 条`]
  ];

  els.legend.innerHTML = items
    .map(([label, value]) => `<div class="legend-row"><span>${label}</span><strong>${value}</strong></div>`)
    .join("");
}

function passesQuickTag(item) {
  if (state.quickTag === "all") return true;
  if (state.quickTag === "priced") return Boolean(item.price);
  if (state.quickTag === "functional") return Boolean(item.function);
  if (state.quickTag === "leather") return /皮/.test(item.material || item.product_title);
  if (state.quickTag === "high-priority") return item.priorityScore >= 75;
  return true;
}

function filterData() {
  const query = state.query.trim().toLowerCase();

  return records.filter(item => {
    const haystack = [item.product_title, item.brand, item.shop_name, item.material, item.style, item.color, item.function, item.notes]
      .join(" ")
      .toLowerCase();

    const matchesQuery = !query || haystack.includes(query);
    const matchesPage = state.page === "all" || item.page_number === state.page;
    const matchesStore = state.store === "all" || item.shop_name === state.store;
    const matchesPrice =
      state.priceStatus === "all" ||
      (state.priceStatus === "priced" && item.price) ||
      (state.priceStatus === "missing" && !item.price);

    return matchesQuery && matchesPage && matchesStore && matchesPrice && passesQuickTag(item);
  });
}

function renderStats(data) {
  const prices = data.map(item => parsePrice(item.price)).filter(Boolean);
  const cards = [
    ["当前结果数", `${data.length}`, "当前筛选条件下的商品数量"],
    ["已补价格", `${data.filter(item => item.price).length}`, "已经找到可用价格的商品数"],
    ["店铺数", `${new Set(data.map(item => item.shop_name)).size}`, "当前结果覆盖的店铺数量"],
    ["价格区间", prices.length ? `¥${Math.min(...prices)} - ¥${Math.max(...prices)}` : "待补抓取", prices.length ? "仅基于已补价格字段" : "当前筛选结果暂无可靠价格"]
  ];

  els.statGrid.innerHTML = cards
    .map(([label, value, note]) => `<article class="stat-card"><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-note">${note}</div></article>`)
    .join("");
}

function renderPipeline(data) {
  const pills = [
    state.config.targetUrl ? "采集模式：网址优先" : "采集模式：关键词优先",
    `执行层：${state.config.executionMode === "chrome" ? "Chrome 已登入网页" : "本地页面直连"}`,
    state.imageTargetUrl ? "主图模式：定向回填" : "主图模式：常规补抓",
    serviceMode ? "服务模式：已启用" : "服务模式：未启用",
    state.config.platform || "平台未填",
    state.config.keyword || "关键词未填",
    state.config.secondaryKeyword || "副关键词未填",
    state.config.scope || "范围未填",
    `单次采集 ${state.config.limit || DEFAULT_CONFIG.limit} 条`
  ];

  els.pipelineMeta.innerHTML = pills.map(item => `<span class="banner-pill">${item}</span>`).join("");

  const cards = [
    ["采集对象", state.config.targetUrl ? "已锁定" : "未指定", state.config.targetUrl ? "后续采集应优先围绕目标网址展开" : "建议先提供具体网址，减少泛抓误差"],
    ["执行模式", state.config.executionMode === "chrome" ? "Chrome 优先" : "本地直连", state.config.executionMode === "chrome" ? "会先生成正式采集任务，等待 Chrome 执行器接手" : "直接请求目标网址并返回页面采集摘要"],
    ["主图回填对象", state.imageTargetUrl ? "已定位" : "未定位", state.imageTargetUrl ? "已切换到指定商品进行主图回填" : "输入商品页网址后可定向补图"],
    ["服务模式", serviceMode ? "开启" : "关闭", serviceMode ? "可尝试解析京东商品页主图并中转下载" : "当前是 file:// 静态模式，无法直接调用中转接口"],
    ["高优先补抓", `${data.filter(item => item.priorityScore >= 75).length}`, "建议先处理首页且字段最缺的商品"]
  ];

  els.healthGrid.innerHTML = cards
    .map(([label, value, detail]) => `<article class="health-card"><div class="health-kicker">${label}</div><div class="health-value">${value}</div><div class="health-detail">${detail}</div></article>`)
    .join("");
}

function renderStoreList(data) {
  const counts = Object.entries(
    data.reduce((accumulator, item) => {
      accumulator[item.shop_name] = (accumulator[item.shop_name] || 0) + 1;
      return accumulator;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  els.storeList.innerHTML =
    counts.map(([name, count]) => `<li><span>${name}</span><strong>${count}</strong></li>`).join("") ||
    `<li><span>暂无数据</span><strong>0</strong></li>`;
}

function renderCompleteness(data) {
  const fields = [
    ["价格", "price"],
    ["主图", "main_image_url"],
    ["材质", "material"],
    ["颜色", "color"],
    ["尺寸", "size"],
    ["功能", "function"]
  ];

  els.completenessBars.innerHTML = fields
    .map(([label, key]) => {
      const ratio = data.length ? (data.filter(item => item[key]).length / data.length) * 100 : 0;
      return `<div><div class="bar-head"><span>${label}</span><strong>${Math.round(ratio)}%</strong></div><div class="bar"><span style="width:${ratio}%"></span></div></div>`;
    })
    .join("");
}

function renderInsights(data) {
  const colors = [...new Set(data.map(item => item.color).filter(Boolean))];
  const materials = [...new Set(data.map(item => item.material).filter(Boolean))];
  const insights = [
    ["颜色覆盖", colors.join("、") || "暂无"],
    ["材质线索", materials.slice(0, 4).join("、") || "暂无"],
    ["功能型商品", `${data.filter(item => item.function).length} 条`]
  ];

  els.insightList.innerHTML = insights.map(([label, value]) => `<li><span>${label}</span><strong>${value}</strong></li>`).join("");
}

function updateSelectedImage(id, updates) {
  const index = records.findIndex(item => item.id === id);
  if (index === -1) return;

  records[index] = computeDerived({ ...records[index], ...updates }, records[index].id);
  persistRecords();
  render();
}

function guessImageFileName(record, imageUrl) {
  const safeTitle = (record.product_title || "product").replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_").slice(0, 48);
  const extMatch = String(imageUrl).match(/\.(jpg|jpeg|png|webp|gif)(?:$|\?)/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
  return `${safeTitle}_main_image.${ext}`;
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok && response.status !== 202) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function downloadAndBackfillImage(id, updates) {
  const record = records.find(item => item.id === id);
  if (!record) return;

  const imageUrl = String(updates.main_image_url || record.main_image_url || "").trim();
  if (!imageUrl) {
    updateSelectedImage(id, { ...updates, image_downloaded: false, image_download_name: "", image_downloaded_at: "" });
    return;
  }

  try {
    const endpoint = serviceMode ? `/api/download-image?url=${encodeURIComponent(imageUrl)}` : imageUrl;
    const response = await fetch(endpoint, { mode: serviceMode ? "same-origin" : "cors" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const fileName = guessImageFileName(record, imageUrl);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);

    updateSelectedImage(id, {
      ...updates,
      image_source: `${updates.image_source || record.image_source || "系统记录"} / 系统已下载`,
      source_confidence: "较高",
      image_downloaded: true,
      image_download_name: fileName,
      image_downloaded_at: new Date().toLocaleString("zh-CN")
    });
  } catch (error) {
    updateSelectedImage(id, {
      ...updates,
      image_source: `${updates.image_source || record.image_source || "系统记录"} / 下载失败`,
      image_downloaded: false,
      image_download_name: "",
      image_downloaded_at: ""
    });
    alert(`主图下载失败：${error.message}\n\n如果这是京东页面图片，通常是因为当前模式无法直接跨域读取图片资源。建议使用本地服务模式打开页面。`);
  }
}

async function resolveAndDownloadFromProductPage(id, productUrl) {
  if (!serviceMode) {
    alert("当前是 file:// 静态模式，无法直接调用本地解析服务。请先用本地服务方式打开这个页面。");
    return;
  }

  try {
    const payload = await fetchJson(`/api/jd-image?productUrl=${encodeURIComponent(productUrl)}`);
    if (!payload.imageUrl) throw new Error(payload.error || "未解析到主图地址");

    await downloadAndBackfillImage(id, {
      main_image_url: payload.imageUrl,
      main_image_hint: payload.hint || "通过商品页源码自动解析到主图",
      image_source: payload.source || "本地服务自动解析商品页"
    });
  } catch (error) {
    alert(`自动解析商品页主图失败：${error.message}`);
  }
}

function renderDetailInspector(data) {
  const selected = data.find(item => item.id === state.selectedId) || data[0] || records[0];
  if (!selected) {
    els.detailInspector.innerHTML = `<div class="hint">暂无可展示商品。</div>`;
    return;
  }

  state.selectedId = selected.id;
  const isImageTarget = state.imageTargetUrl && normalizeUrl(state.imageTargetUrl) === normalizeUrl(selected.product_url);

  els.detailInspector.innerHTML = `
    <div class="detail-hero">
      <h3 class="detail-title">${selected.product_title}</h3>
      <div class="detail-meta">
        <span>${selected.brand}</span>
        <span>${selected.shop_name}</span>
        <span>第 ${selected.page_number} 页 / 第 ${selected.rank_on_page} 位</span>
        <span>${selected.enrichmentStatus}</span>
        ${selected.external_imported ? `<span class="external-pill">⤓ 外部资料</span>` : ""}
        ${isImageTarget ? `<span style="color:var(--good);border-color:rgba(45,122,94,.18);background:rgba(45,122,94,.08)">当前主图回填对象</span>` : ""}
      </div>
      ${state.config.targetUrl ? `<div class="notes" style="margin-bottom:14px">当前任务已指定采集目标网址：<br><a href="${state.config.targetUrl}" target="_blank" rel="noreferrer">${state.config.targetUrl}</a><br>后续资料采集会默认优先从这个网址开始，而不是先走泛关键词搜索。</div>` : ""}
      <div class="detail-price"><strong>${formatPrice(selected.price) || "待补价格"}</strong><em>${selected.price_source}</em></div>
      <div class="image-workbench">
        <div class="image-preview">
          ${
            selected.main_image_url
              ? `<img src="${selected.main_image_url}" alt="${selected.product_title}">`
              : `<div class="image-empty"><strong>主图待补抓取</strong><br>当前还没有可直接展示的原始图片地址。<br>${selected.main_image_hint || "建议优先使用自动解析商品页主图。"} </div>`
          }
        </div>
        <div class="image-form">
          <div class="detail-box">
            <h3>主图状态说明</h3>
            <p>${selected.main_image_url ? "系统已经记录主图地址，可继续下载与回填。" : selected.main_image_hint || "当前还没有可直接使用的主图地址，建议优先使用自动解析商品页主图。"}<br>来源：${selected.image_source || "待详情页源码补抓"}</p>
          </div>
          <div class="image-form-actions">
            <button class="mini-button ghost" id="downloadImageUpdate" type="button">下载并回填主图</button>
            <button class="mini-button ghost" id="resolveImageFromProductPage" type="button">自动解析商品页主图</button>
            <button class="mini-button secondary" id="clearImageUpdate" type="button">清空主图</button>
          </div>
          <div class="service-banner ${serviceMode ? "" : "warn"}">
            ${
              serviceMode
                ? "当前是本地服务模式。系统可以通过 /api/jd-image 解析商品页主图，再通过 /api/download-image 中转下载。"
                : "当前是 file:// 静态预览模式。要让系统直接从京东商品页解析并下载主图，请改用本地服务模式打开页面。地址示例：http://127.0.0.1:8787/"
            }
          </div>
          ${
            selected.image_downloaded
              ? `<div class="download-status">系统已下载主图：${selected.image_download_name || "未命名文件"}<br>下载时间：${selected.image_downloaded_at || "未知"}</div>`
              : `<div class="download-status warn">如要系统直接下载主图，当前必须先有可访问的主图 URL，或在服务模式下使用“自动解析商品页主图”。</div>`
          }
          <div class="hint">系统只保留自动补图与下载动作，不再暴露手动编辑主图地址的输入框。</div>
        </div>
      </div>
      <div class="detail-columns">
        <div class="detail-box"><h3>材质</h3><p>${selected.material || "空白"}</p></div>
        <div class="detail-box"><h3>颜色</h3><p>${selected.color || "空白"}</p></div>
        <div class="detail-box"><h3>尺寸</h3><p>${selected.size || "空白"}</p></div>
        <div class="detail-box"><h3>功能</h3><p>${selected.function || "空白"}</p></div>
        <div class="detail-box"><h3>主图状态</h3><p>${selected.main_image_url ? "已回填原图地址" : selected.main_image_hint || "待详情页源码补抓"}</p></div>
        <div class="detail-box"><h3>采集方式</h3><p>${selected.capture_method}</p></div>
      </div>
      <div class="notes">${selected.notes}</div>
      ${selected.external_imported ? `<div class="notes" style="margin-top:10px">外部资料来源：${selected.external_source_name || "未命名文件"}</div>` : ""}
      <div class="detail-actions">
        <a class="button" href="${selected.product_url}" target="_blank" rel="noreferrer">打开商品页</a>
        <a class="button secondary" href="${selected.product_url}" target="_blank" rel="noreferrer">查看原始链接</a>
      </div>
    </div>
  `;

  document.getElementById("downloadImageUpdate")?.addEventListener("click", () => {
    downloadAndBackfillImage(selected.id, {
      main_image_url: selected.main_image_url,
      main_image_hint: selected.main_image_hint,
      image_source: selected.image_source || "系统记录"
    });
  });

  document.getElementById("resolveImageFromProductPage")?.addEventListener("click", () => {
    resolveAndDownloadFromProductPage(selected.id, selected.product_url);
  });

  document.getElementById("clearImageUpdate")?.addEventListener("click", () => {
    updateSelectedImage(selected.id, {
      main_image_url: "",
      main_image_hint: "",
      image_source: "待详情页源码补抓",
      source_confidence: "中",
      image_downloaded: false,
      image_download_name: "",
      image_downloaded_at: ""
    });
  });
}

function renderBacklog(data) {
  const backlog = [...data]
    .filter(item => item.missingPrice || item.missingImage)
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .slice(0, 6);

  els.backlogList.innerHTML =
    backlog
      .map(
        item => `
          <article class="queue-item">
            <div class="queue-top">
              <div class="queue-title">${item.product_title}</div>
              <div class="queue-score">优先级 ${item.priorityScore}</div>
            </div>
            <div class="queue-meta">
              <span>${item.missingPrice ? "待补价格" : "价格已补"}</span>
              <span>${item.missingImage ? "待补主图" : "主图已补"}</span>
              <span>${item.price_source}</span>
              <span>${item.capture_method}</span>
            </div>
          </article>
        `
      )
      .join("") || `<div class="hint">当前筛选没有待补项。</div>`;
}

function renderCards(data) {
  els.cardCount.textContent = `当前展示 ${data.length} 条`;

  els.cards.innerHTML =
    data
      .map(item => {
        const isImageTarget = state.imageTargetUrl && normalizeUrl(state.imageTargetUrl) === normalizeUrl(item.product_url);
        return `
          <article class="product-card${state.selectedId === item.id ? " active" : ""}" data-id="${item.id}">
            <div class="product-cover">
              <div class="cover-stack">
                <span class="cover-badge">${item.main_image_url ? "已补主图" : "主图待补抓取"}</span>
                <span class="status-chip">${item.enrichmentStatus}</span>
              </div>
              <span class="cover-rank">P${item.page_number} / #${item.rank_on_page}</span>
            </div>
            <div class="product-body">
              <div class="product-topline">
                <div>
                  <h3 class="product-title">${item.product_title}</h3>
                  <div class="product-brand">${item.brand} · ${item.shop_name}</div>
                </div>
                <div class="product-price">${item.price ? `<span class="price-value">${formatPrice(item.price)}</span>` : `<span class="price-empty">待补价格</span>`}</div>
              </div>
              <div class="micro-meta">
                <span class="micro-pill">第 ${item.page_number} 页</span>
                <span class="micro-pill">页内第 ${item.rank_on_page} 位</span>
                <span class="micro-pill">${item.enrichmentStatus}</span>
                ${item.external_imported ? `<span class="micro-pill external-pill">⤓ 外部资料</span>` : ""}
                ${item.image_downloaded ? `<span class="micro-pill focus-pill">主图已下载</span>` : ""}
                ${isImageTarget ? `<span class="micro-pill focus-pill">主图回填对象</span>` : ""}
              </div>
              <div class="spec-grid">
                <div class="spec"><div class="spec-label">材质</div><div class="spec-value">${item.material || "空白"}</div></div>
                <div class="spec"><div class="spec-label">颜色</div><div class="spec-value">${item.color || "空白"}</div></div>
                <div class="spec"><div class="spec-label">尺寸</div><div class="spec-value">${item.size || "空白"}</div></div>
                <div class="spec"><div class="spec-label">功能</div><div class="spec-value">${item.function || "空白"}</div></div>
              </div>
              <details class="fold">
                <summary>展开来源说明与备注</summary>
                <div class="source-row">
                  <span class="source-pill">价格来源：${item.price_source}</span>
                  <span class="source-pill">主图来源：${item.image_source}</span>
                  <span class="source-pill">置信度：${item.source_confidence}</span>
                </div>
                <div class="notes" style="margin-top:10px">${item.notes}</div>
              </details>
            </div>
          </article>
        `;
      })
      .join("") || `<div class="hint">当前筛选没有命中商品。</div>`;

  els.cards.querySelectorAll(".product-card").forEach(card => {
    card.addEventListener("click", () => {
      state.selectedId = Number(card.dataset.id);
      render();
    });
  });
}

function renderTable(data) {
  els.tableCount.textContent = `当前展示 ${data.length} 条`;
  els.tableBody.innerHTML = data
    .map(
      item => `
        <tr>
          <td><a href="${item.product_url}" target="_blank" rel="noreferrer">${item.product_title}</a>${item.external_imported ? `<div class="external-row" style="margin-top:6px">⤓ 外部资料</div>` : ""}</td>
          <td>${item.brand}</td>
          <td>${item.shop_name}</td>
          <td>${formatPrice(item.price) || "空白"}</td>
          <td>${formatPrice(item.discount_price || item.price) || "空白"}</td>
          <td>${formatPrice(item.original_price) || "空白"}</td>
          <td>${item.price_source}</td>
          <td>${item.main_image_url ? "已补原图地址" : item.main_image_hint || "待补"}</td>
          <td>${item.material || "空白"}</td>
          <td>${item.color || "空白"}</td>
          <td>${item.size || "空白"}</td>
          <td>${item.function || "空白"}</td>
          <td>${item.page_number}</td>
          <td>${item.rank_on_page}</td>
          <td>${item.enrichmentStatus}</td>
        </tr>
      `
    )
    .join("");
}

function applyImportedFieldPresentation(data) {
  const itemById = new Map(data.map(item => [Number(item.id), item]));

  const table = els.tableBody?.closest("table");
  const headRow = table?.querySelector("thead tr");
  if (headRow && !headRow.querySelector('[data-col="style"]')) {
    const materialHead = headRow.children[8];
    const styleHead = document.createElement("th");
    styleHead.setAttribute("data-col", "style");
    styleHead.textContent = "风格";
    if (materialHead?.nextSibling) {
      headRow.insertBefore(styleHead, materialHead.nextSibling);
    } else {
      headRow.appendChild(styleHead);
    }
  }

  els.tableBody?.querySelectorAll("tr").forEach((row, index) => {
    const item = data[index];
    if (!item) return;
    let styleCell = row.querySelector('[data-col="style"]');
    if (!styleCell) {
      const materialCell = row.children[8];
      styleCell = document.createElement("td");
      styleCell.setAttribute("data-col", "style");
      if (materialCell?.nextSibling) {
        row.insertBefore(styleCell, materialCell.nextSibling);
      } else {
        row.appendChild(styleCell);
      }
    }
    styleCell.textContent = item.style || "空白";
  });

  els.cards?.querySelectorAll(".product-card").forEach(card => {
    const item = itemById.get(Number(card.dataset.id));
    if (!item) return;
    const specGrid = card.querySelector(".spec-grid");
    if (!specGrid) return;
    let styleSpec = specGrid.querySelector('[data-field="style"]');
    if (!styleSpec) {
      styleSpec = document.createElement("div");
      styleSpec.className = "spec";
      styleSpec.setAttribute("data-field", "style");
      styleSpec.innerHTML = `<div class="spec-label">风格</div><div class="spec-value"></div>`;
      const materialSpec = specGrid.children[0];
      if (materialSpec?.nextSibling) {
        specGrid.insertBefore(styleSpec, materialSpec.nextSibling);
      } else {
        specGrid.appendChild(styleSpec);
      }
    }
    const value = styleSpec.querySelector(".spec-value");
    if (value) value.textContent = item.style || "空白";
  });

  const selected = data.find(item => item.id === state.selectedId) || data[0] || records[0];
  const detailColumns = els.detailInspector?.querySelector(".detail-columns");
  if (detailColumns && selected) {
    let styleBox = detailColumns.querySelector('[data-field="style"]');
    if (!styleBox) {
      styleBox = document.createElement("div");
      styleBox.className = "detail-box";
      styleBox.setAttribute("data-field", "style");
      styleBox.innerHTML = `<h3>风格</h3><p></p>`;
      const materialBox = detailColumns.children[0];
      if (materialBox?.nextSibling) {
        detailColumns.insertBefore(styleBox, materialBox.nextSibling);
      } else {
        detailColumns.appendChild(styleBox);
      }
    }
    const value = styleBox.querySelector("p");
    if (value) value.textContent = selected.style || "空白";
  }
}

function renderProductTargetStatus() {
  if (!state.imageTargetUrl) {
    els.productTargetStatus.textContent = "还没有指定主图回填对象。建议优先使用 Chrome 已登入网页中的真实商品链接。";
    return;
  }

  const matched = findRecordByProductUrl(state.imageTargetUrl);
  els.productTargetStatus.innerHTML = matched
    ? `已锁定主图回填对象：<strong>${matched.product_title}</strong><br>${matched.product_url}`
    : `已记录目标网址，但当前结果中还没有匹配到对应商品：<br>${state.imageTargetUrl}`;
}

function renderRunStatus() {
  els.runStatus.innerHTML = state.run.summary;
}

function resetProductTableData() {
  clearImportedRecords();
  const rebuilt = loadBaselineRecords().map((item, index) => computeDerived(item, index));
  records.splice(0, records.length, ...rebuilt);
  state.selectedId = records[0]?.id ?? 0;
  refreshFilterOptions();
  els.externalImportStatus.textContent = "已清空外部补充资料，产品明细表已恢复到当前基准采集结果。";
}

function clearExternalImportedDataOnly() {
  clearImportedRecords();
  const rebuilt = loadBaselineRecords().map((item, index) => computeDerived(item, index));
  records.splice(0, records.length, ...rebuilt);
  state.selectedId = records[0]?.id ?? 0;
  refreshFilterOptions();
  els.externalImportStatus.textContent = "已清除外部资料补充，当前仅保留应用内基准采集结果。";
}

function clearJobPolling() {
  if (state.jobPollTimer) {
    clearTimeout(state.jobPollTimer);
    state.jobPollTimer = null;
  }
}

async function pollJobStatus(jobId) {
  if (!serviceMode || !jobId) return;

  clearJobPolling();

  try {
    const payload = await fetchJson(`/api/collect-status?jobId=${encodeURIComponent(jobId)}`);
    const statusInfo = payload.status || {};

    if (statusInfo.status === "completed" && payload.result) {
      state.run.status = "done";
      state.run.summary = `Chrome 采集任务已完成。<br>任务编号：<strong>${jobId}</strong><br>状态：${statusInfo.status}<br>更新时间：${statusInfo.updatedAt || "未知"}<br>${statusInfo.message || "结果已回写到任务目录。"}<br>返回记录：<strong>${(payload.result.records || []).length}</strong> 条`;
      state.activeJobId = "";
      render();
      return;
    }

    if (statusInfo.status === "failed") {
      state.run.status = "warn";
      state.run.summary = `Chrome 采集任务失败。<br>任务编号：<strong>${jobId}</strong><br>${statusInfo.message || "执行器回写了失败状态。"}<br>更新时间：${statusInfo.updatedAt || "未知"}`;
      state.activeJobId = "";
      render();
      return;
    }

    state.run.status = "active";
    state.run.summary = `Chrome 采集任务已排队。<br>任务编号：<strong>${jobId}</strong><br>当前状态：${statusInfo.status || "queued"}<br>${statusInfo.message || "等待执行器接手。"}<br>页面会自动轮询最新状态。`;
    render();
    state.jobPollTimer = setTimeout(() => pollJobStatus(jobId), 4000);
  } catch (error) {
    state.run.status = "warn";
    state.run.summary = `读取 Chrome 任务状态失败。<br>任务编号：<strong>${jobId}</strong><br>失败原因：${error.message}`;
    render();
  }
}

function downloadCsv_legacyDup(data) {
  const headers = ["平台", "关键词", "商品名称", "品牌", "店铺", "当前价格", "价格来源", "主图状态", "材质", "颜色", "尺寸", "功能", "页码", "页内排名", "补强状态", "商品链接"];
  const rows = data.map(item => [
    state.config.platform || item.platform,
    state.config.keyword || item.keyword,
    item.product_title,
    item.brand,
    item.shop_name,
    item.price,
    item.price_source,
    item.main_image_url || item.main_image_hint,
    item.material,
    item.color,
    item.size,
    item.function,
    item.page_number,
    item.rank_on_page,
    item.enrichmentStatus,
    item.product_url
  ]);

  const contextRows = state.config.targetUrl ? [["采集目标网址", state.config.targetUrl]] : [];
  const csv = [...contextRows, headers, ...rows]
    .map(row => row.map(value => `"${String(value || "").replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "minhua-ai-dashboard.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

function parseCsvText(text) {
  const rows = [];
  let current = "";
  let row = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(current);
      if (row.some(cell => String(cell).trim() !== "")) rows.push(row);
      row = [];
      current = "";
      continue;
    }

    current += char;
  }

  row.push(current);
  if (row.some(cell => String(cell).trim() !== "")) rows.push(row);
  return rows;
}

function convertCsvRowsToObjects(rows) {
  if (!rows.length) return [];
  const headers = rows[0].map(value => String(value || "").trim().replace(/^\ufeff/, ""));
  return rows.slice(1).map(values => {
    const item = {};
    headers.forEach((header, index) => {
      item[header] = values[index] ?? "";
    });
    return item;
  });
}

async function importExternalDataFile(file) {
  if (!file) return;

  const text = await file.text();
  let rawItems = [];

  if (file.name.toLowerCase().endsWith(".json")) {
    const payload = JSON.parse(text);
    rawItems = Array.isArray(payload) ? payload : Array.isArray(payload.records) ? payload.records : [];
  } else if (file.name.toLowerCase().endsWith(".csv")) {
    rawItems = convertCsvRowsToObjects(parseCsvText(text));
  } else {
    throw new Error("仅支持 JSON 或 CSV 文件");
  }

  if (!rawItems.length) {
    throw new Error("文件里没有可导入的数据记录");
  }

  const imported = rawItems.map(item => {
    const source = item || {};
    const canonical = {
      ...source,
      product_title:
        source.product_title ??
        source.product_name ??
        source.name ??
        source.title ??
        source["商品名称"] ??
        source["商品名"] ??
        source["产品名称"] ??
        source["产品名"] ??
        source["标题"] ??
        "",
      style:
        source.style ??
        source.product_style ??
        source.design_style ??
        source["风格"] ??
        source["产品风格"] ??
        source["设计风格"] ??
        ""
    };
    canonical.product_title =
      canonical.product_title ||
      source["产品简名"] ||
      source["商品名称"] ||
      source["商品名"] ||
      source["产品名称"] ||
      source["产品名"] ||
      source["原始标题"] ||
      "";
    canonical.price =
      canonical.price ||
      source["优惠后价格"] ||
      source["当前价格"] ||
      source["价格"] ||
      "";
    canonical.discount_price =
      source.discount_price ||
      source["优惠后价格"] ||
      canonical.price ||
      "";
    canonical.color =
      canonical.color ||
      source["颜色"] ||
      "";
    canonical.material =
      canonical.material ||
      source["材质"] ||
      "";
    canonical.size =
      canonical.size ||
      source["标题尺寸"] ||
      source["组合/规格"] ||
      source["尺寸"] ||
      "";
    canonical.style =
      canonical.style ||
      source["风格"] ||
      source["产品风格"] ||
      source["设计风格"] ||
      "";
    canonical.function =
      canonical.function ||
      source["功能/配置"] ||
      source["功能"] ||
      "";
    canonical.notes =
      canonical.notes ||
      source["备注"] ||
      source["原始标题"] ||
      "";
    canonical.original_price =
      source.original_price ||
      source["优惠前价格"] ||
      "";
    canonical.specification =
      source.specification ||
      source["组合/规格"] ||
      "";
    canonical.original_title =
      source.original_title ||
      source["原始标题"] ||
      "";
    const normalized = normalizeExternalRecord(canonical, file.name);
    return {
      ...normalized,
      product_title: canonical.product_title || normalized.product_title,
      price: canonical.price || normalized.price || "",
      discount_price: canonical.discount_price || normalized.discount_price || canonical.price || normalized.price || "",
      original_price: canonical.original_price || normalized.original_price || "",
      color: canonical.color || normalized.color || "",
      material: canonical.material || normalized.material || "",
      size: canonical.size || normalized.size || "",
      specification: canonical.specification || normalized.specification || "",
      style: canonical.style || normalized.style || "",
      function: canonical.function || normalized.function || "",
      notes: canonical.notes || normalized.notes || "",
      original_title: canonical.original_title || normalized.original_title || ""
    };
  });
  const currentRecords = records.map(item => ({ ...item }));
  let alignedCount = 0;

  for (const item of imported) {
    if (findAlignedRecordIndex(currentRecords, item) >= 0) {
      alignedCount += 1;
    }
  }

  const appendedCount = imported.length - alignedCount;
  const existingImported = loadImportedRecords();
  const mergedImported = applyImportedSupplements(existingImported, imported);
  saveImportedRecords(mergedImported);
  replaceRecords(records.map(item => ({ ...item })));

  els.externalImportStatus.innerHTML = `已导入外部资料：<strong>${file.name}</strong><br>成功对齐：${alignedCount} 条，新增记录：${appendedCount} 条。外部资料已自动与应用数据对齐，并以明显标识显示。`;
}

function triggerExternalDataPicker() {
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = ".json,.csv";
  picker.style.position = "fixed";
  picker.style.left = "-9999px";
  picker.style.top = "0";

  picker.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    try {
      if (!file) return;
      await handleExternalDataFile(file);
    } finally {
      picker.remove();
    }
  });

  document.body.appendChild(picker);

  if (typeof picker.showPicker === "function") {
    picker.showPicker();
  } else {
    picker.click();
  }
}

async function handleExternalDataFile(file) {
  if (!file) return;
  try {
    await importExternalDataFile(file);
    render();
  } catch (error) {
    els.externalImportStatus.textContent = `导入失败：${error.message}`;
  }
}

function setImportDropzoneState(active) {
  if (!els.importDropzone) return;
  els.importDropzone.classList.toggle("active", Boolean(active));
}

function normalizeImportLayout() {
  if (!els.importDropzone || !els.externalImportStatus) return;

  const actionsRow = els.importDropzone.closest(".actions");
  if (actionsRow) {
    actionsRow.insertAdjacentElement("afterend", els.importDropzone);
  }
}

function render() {
  const data = filterData();
  buildHeroMeta();
  buildLegend();
  renderProductTargetStatus();
  applyCleanCopyOverrides();
  renderRunStatus();
  renderStats(data);
  renderPipeline(data);
  renderStoreList(data);
  renderCompleteness(data);
  renderInsights(data);
  renderDetailInspector(data);
  renderBacklog(data);
  renderCards(data);
  renderTable(data);
  applyImportedFieldPresentation(data);
}

async function startSearchRun() {
  applyConfigFromInputs();
  clearJobPolling();

  if (!state.config.targetUrl) {
    state.run.status = "warn";
    state.run.summary = "未发起采集任务。请先填写“采集目标网址”，系统才会依照筛选条件面向该网址执行资料采集。";
    render();
    return;
  }

  state.run.started = true;
  state.run.status = "active";
  state.run.startedAt = new Date().toLocaleString("zh-CN");
  state.run.summary = `正在执行采集任务...<br>目标网址：<strong>${state.config.targetUrl}</strong><br>执行模式：<strong>${state.config.executionMode === "chrome" ? "Chrome 已登入网页" : "本地页面直连"}</strong><br>采集条件：${state.config.platform} / ${state.config.keyword}${state.config.secondaryKeyword ? ` / ${state.config.secondaryKeyword}` : ""} / ${state.config.scope}<br>单次采集数量：<strong>${state.config.limit} 条</strong><br>启动时间：${state.run.startedAt}`;
  render();

  if (!serviceMode) {
    state.run.status = "warn";
    state.run.summary = `当前页面不是本地服务模式，无法真正请求目标网址。<br>请使用 <strong>http://127.0.0.1:8787/</strong> 打开后再执行采集。`;
    render();
    return;
  }

  try {
    const query = new URLSearchParams({
      targetUrl: state.config.targetUrl,
      executionMode: state.config.executionMode,
      platform: state.config.platform,
      keyword: state.config.keyword,
      secondaryKeyword: state.config.secondaryKeyword || "",
      scope: state.config.scope,
      limit: String(state.config.limit)
    });

    const payload = await fetchJson(`/api/collect?${query.toString()}`);

    if (payload.queued && payload.jobId) {
      state.activeJobId = payload.jobId;
      state.run.status = "active";
      state.run.summary = `Chrome 采集任务已排队。<br>任务编号：<strong>${payload.jobId}</strong><br>目标网址：<strong>${payload.targetUrl}</strong><br>当前状态：${payload.status}<br>${payload.statusMessage}<br>任务文件：${payload.jobRequestFile}`;
      render();
      pollJobStatus(payload.jobId);
      return;
    }

    if (Array.isArray(payload.records) && payload.records.length) {
      replaceRecords(payload.records, { saveBaseline: true });
    }

    state.run.status = "done";
    state.run.summary = `已执行采集任务。<br>目标网址：<strong>${payload.targetUrl}</strong><br>执行模式：<strong>${payload.executionMode === "html" ? "本地页面直连" : "Chrome 已登入网页"}</strong><br>页面类型：${payload.mode === "product" ? "商品页" : "列表页 / 搜索页"}<br>页面标题：${payload.title || "未识别"}<br>采集到商品链接：<strong>${payload.productCount}</strong> 条<br>采集到候选图片：<strong>${payload.imageCandidateCount}</strong> 条<br>单次采集上限：<strong>${payload.limit}</strong> 条<br>采集时间：${payload.collectedAt}<br>${payload.textPreview ? `页面摘要：${payload.textPreview}` : ""}`;
  } catch (error) {
    state.run.status = "warn";
    state.run.summary = `采集任务执行失败。<br>目标网址：<strong>${state.config.targetUrl}</strong><br>失败原因：${error.message}<br>请确认目标网址可访问，且本地服务已按最新脚本重启。`;
  }

  render();
}

function resetFilters() {
  clearJobPolling();
  state.query = "";
  state.page = "all";
  state.store = "all";
  state.priceStatus = "all";
  state.quickTag = "all";
  state.selectedId = records[0]?.id ?? 0;
  state.imageTargetUrl = "";
  state.activeJobId = "";
  state.run = {
    started: false,
    status: "idle",
    startedAt: "",
    summary: CLEAN_DEFAULT_RUN_SUMMARY
  };

  els.keywordSearch.value = "";
  els.pageFilter.value = "all";
  els.storeFilter.value = "all";
  els.priceFilter.value = "all";
  syncInputsFromState();
  buildQuickTags();
  render();
}

function bindEvents() {
  els.locateProductUrl.addEventListener("click", () => {
    const url = els.productPageUrlInput.value.trim();
    state.imageTargetUrl = url;
    const matched = findRecordByProductUrl(url);
    if (matched) state.selectedId = matched.id;
    buildHeroMeta();
    render();
  });

  els.clearProductTarget.addEventListener("click", () => {
    state.imageTargetUrl = "";
    els.productPageUrlInput.value = "";
    buildHeroMeta();
    render();
  });

  els.applyConfig.addEventListener("click", () => {
    applyConfigFromInputs();
    buildHeroMeta();
    render();
  });

  els.startSearch.addEventListener("click", () => {
    startSearchRun();
  });

  els.keywordSearch.addEventListener("input", event => {
    state.query = event.target.value;
    render();
  });

  els.pageFilter.addEventListener("change", event => {
    state.page = event.target.value;
    render();
  });

  els.storeFilter.addEventListener("change", event => {
    state.store = event.target.value;
    render();
  });

  els.priceFilter.addEventListener("change", event => {
    state.priceStatus = event.target.value;
    render();
  });

  els.exportCsv.addEventListener("click", () => {
    downloadCsv(filterData());
  });

  els.importExternalData.addEventListener("click", () => {
    triggerExternalDataPicker();
  });

  els.importDropzone?.addEventListener("click", () => {
    triggerExternalDataPicker();
  });

  els.importDropzone?.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      triggerExternalDataPicker();
    }
  });

  ["dragenter", "dragover"].forEach(eventName => {
    els.importDropzone?.addEventListener(eventName, event => {
      event.preventDefault();
      setImportDropzoneState(true);
    });
  });

  ["dragleave", "dragend"].forEach(eventName => {
    els.importDropzone?.addEventListener(eventName, () => {
      setImportDropzoneState(false);
    });
  });

  els.importDropzone?.addEventListener("drop", async event => {
    event.preventDefault();
    setImportDropzoneState(false);
    const file = event.dataTransfer?.files?.[0];
    await handleExternalDataFile(file);
  });

  els.importDropzone?.addEventListener("paste", async event => {
    const file = [...(event.clipboardData?.files || [])][0];
    if (!file) return;
    event.preventDefault();
    await handleExternalDataFile(file);
  });

  els.externalDataFile.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      await handleExternalDataFile(file);
    } catch (error) {
      els.externalImportStatus.textContent = `导入失败：${error.message}`;
    } finally {
      els.externalDataFile.value = "";
    }
  });

  els.resetFilters.addEventListener("click", () => {
    resetFilters();
  });

  els.clearExternalImportedData?.addEventListener("click", () => {
    clearExternalImportedDataOnly();
    render();
  });

  els.clearExternalImportedDataTop?.addEventListener("click", () => {
    clearExternalImportedDataOnly();
    render();
  });

  els.resetProductTable?.addEventListener("click", () => {
    resetProductTableData();
    render();
  });
}

function applyImportedSupplements(baseRecords, importedRecords) {
  const merged = baseRecords.map(item => ({ ...item }));

  for (const incoming of importedRecords) {
    const normalizedIncoming = normalizeExternalRecord(incoming, incoming.external_source_name || "外部资料");
    normalizedIncoming.style =
      incoming?.style ??
      incoming?.product_style ??
      incoming?.design_style ??
      incoming?.["风格"] ??
      incoming?.["产品风格"] ??
      incoming?.["设计风格"] ??
      normalizedIncoming.style ??
      "";
    normalizedIncoming.discount_price =
      incoming?.discount_price ??
      incoming?.["优惠后价格"] ??
      normalizedIncoming.discount_price ??
      normalizedIncoming.price ??
      "";
    normalizedIncoming.original_price =
      incoming?.original_price ??
      incoming?.["优惠前价格"] ??
      normalizedIncoming.original_price ??
      "";

    const existingIndex = findAlignedRecordIndex(merged, normalizedIncoming);

    if (existingIndex >= 0) {
      merged[existingIndex] = mergeRecordData(merged[existingIndex], normalizedIncoming);
    } else {
      merged.push(normalizedIncoming);
    }
  }

  return merged;
}

function downloadCsv(data) {
  const headers = ["平台", "关键词", "商品名称", "品牌", "店铺", "当前价格", "优惠后价格", "优惠前价格", "价格来源", "主图状态", "材质", "风格", "颜色", "尺寸", "功能", "页码", "页内排名", "补强状态", "商品链接"];
  const rows = data.map(item => [
    state.config.platform || item.platform,
    state.config.keyword || item.keyword,
    item.product_title,
    item.brand,
    item.shop_name,
    item.price,
    item.discount_price || item.price,
    item.original_price,
    item.price_source,
    item.main_image_url || item.main_image_hint,
    item.material,
    item.style,
    item.color,
    item.size,
    item.function,
    item.page_number,
    item.rank_on_page,
    item.enrichmentStatus,
    item.product_url
  ]);

  const contextRows = state.config.targetUrl ? [["采集目标网址", state.config.targetUrl]] : [];
  const csv = [...contextRows, headers, ...rows]
    .map(row => row.map(value => `"${String(value || "").replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "minhua-ai-dashboard.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

function init() {
  updatePageCopy();
  syncInputsFromState();
  normalizeImportLayout();
  if (els.clearExternalImportedDataTop) {
    els.clearExternalImportedDataTop.textContent = "清除外部资料补充";
  }
  if (els.importDropzone) {
    const title = els.importDropzone.querySelector(".import-dropzone-title");
    const copy = els.importDropzone.querySelector(".import-dropzone-copy");
    if (title) title.textContent = "拖拽导入外部资料";
    if (copy) copy.textContent = "将 JSON 或 CSV 文件拖到这里，也支持点击此区域作为兜底。";
  }
  buildHeroMeta();
  buildLegend();
  refreshFilterOptions();
  buildQuickTags();
  bindEvents();
  render();
}

init();
