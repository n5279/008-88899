import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const previewDir = path.join(rootDir, "preview");
const runtimeDir = path.join(rootDir, "runtime");
const jobsDir = path.join(runtimeDir, "collection-jobs");
const host = "127.0.0.1";
const port = 8787;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml"
};

async function ensureRuntimeDirs() {
  await fs.mkdir(jobsDir, { recursive: true });
}

function sendJson(res, status, payload) {
  const text = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(text);
}

function sendText(res, status, text) {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(text);
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function parseJsonBody(req) {
  const text = await readRequestBody(req);
  return text ? JSON.parse(text) : {};
}

function normalizeImageUrl(url) {
  if (!url) return "";
  let value = String(url).replace(/\\u002F/g, "/").replace(/\\\//g, "/").trim();
  if (value.startsWith("//")) value = `https:${value}`;
  if (!value.startsWith("http")) value = value.replace(/^\/+/, "");
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  return value;
}

function extractImageCandidates(html) {
  const found = new Set();
  const patterns = [
    /(?:https?:)?\\?\/\\?\/[^"'\\\s]+360buyimg\.com[^"'\\\s]+\.(?:jpg|jpeg|png|webp)/gi,
    /(?:https?:)?\/\/[^"'\\\s]+360buyimg\.com[^"'\\\s]+\.(?:jpg|jpeg|png|webp)/gi,
    /"imageList"\s*:\s*(\[[\s\S]*?\])/i,
    /"lazyLoadImg"\s*:\s*"([^"]+)"/gi,
    /"imageurl"\s*:\s*"([^"]+)"/gi
  ];

  for (const pattern of patterns) {
    if (String(pattern).includes("imageList")) {
      const match = html.match(pattern);
      if (match?.[1]) {
        const listBlock = match[1];
        const inner =
          listBlock.match(
            /(?:https?:)?\\?\/\\?\/[^"'\\\s]+360buyimg\.com[^"'\\\s]+\.(?:jpg|jpeg|png|webp)/gi
          ) || [];
        inner.forEach(item => found.add(normalizeImageUrl(item)));
      }
      continue;
    }

    let match;
    while ((match = pattern.exec(html)) !== null) {
      const candidate = normalizeImageUrl(match[1] || match[0]);
      if (candidate.includes("360buyimg.com")) found.add(candidate);
    }
  }

  return [...found].filter(Boolean);
}

async function fetchUrl(url, binary = false) {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      Accept: binary ? "*/*" : "text/html,application/xhtml+xml"
    }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return binary ? response : response.text();
}

function extractTitle(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function extractProductLinks(html, limit = 50) {
  const links = [];
  const seen = new Set();
  const regex = /(?:https?:)?\/\/item\.jd\.com\/(\d+)\.html/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const url = canonicalizeJdProductUrl(match[0]);
    if (!seen.has(url)) {
      seen.add(url);
      links.push(url);
    }
    if (links.length >= limit) break;
  }
  return links;
}

function extractTextPreview(html) {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.slice(0, 280);
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanJdTitle(title) {
  return String(title || "")
    .replace(/[-_].*京东.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSkuId(productUrl) {
  const match = String(productUrl || "").match(/item\.jd\.com\/(\d+)\.html/i);
  return match?.[1] || "";
}

function canonicalizeJdProductUrl(value) {
  const sku = extractSkuId(value);
  return sku ? `https://item.jd.com/${sku}.html` : "";
}

function extractFirstMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      return match[1].replace(/\s+/g, " ").trim();
    }
  }
  return "";
}

function extractSpecValue(plainText, labels) {
  for (const label of labels) {
    const pattern = new RegExp(`${label}[：:]\\s*([^\\s]{1,40}(?:\\s+[^\\s]{1,40}){0,3})`);
    const match = plainText.match(pattern);
    if (match?.[1]) {
      return match[1].replace(/[|/]+$/g, "").trim();
    }
  }
  return "";
}

function inferFunction(plainText, title) {
  const text = `${plainText} ${title}`;
  const flags = ["电动", "储物", "可拆洗", "可躺", "小户型", "头层牛皮", "真皮"];
  return flags.filter(flag => text.includes(flag)).join(" / ");
}

async function fetchJsonUrl(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      Accept: "application/json,text/plain,*/*"
    }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function fetchJdPrice(skuId) {
  if (!skuId) return "";
  try {
    const payload = await fetchJsonUrl(`https://p.3.cn/prices/mgets?skuIds=J_${skuId}&type=1`);
    const first = Array.isArray(payload) ? payload[0] : null;
    return first?.p && first.p !== "-1" ? String(first.p) : "";
  } catch {
    return "";
  }
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const currentIndex = cursor++;
      try {
        results[currentIndex] = await worker(items[currentIndex], currentIndex);
      } catch (error) {
        results[currentIndex] = {
          ok: false,
          error: error.message,
          item: items[currentIndex]
        };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

async function collectJdProductRecord(productUrl, context = {}) {
  const normalizedUrl = canonicalizeJdProductUrl(productUrl) || productUrl;
  const html = await fetchUrl(normalizedUrl);
  const skuId = extractSkuId(normalizedUrl);
  const title = cleanJdTitle(extractTitle(html));
  const plainText = stripHtml(html);
  const imageCandidates = extractImageCandidates(html);
  const discoveredAt = context.discoveredAt || new Date().toISOString();
  const price = await fetchJdPrice(skuId);
  const brand =
    extractFirstMatch(html, [/"brandName"\s*:\s*"([^"]+)"/i, /品牌[：:]\s*([^<\n\r]+)/i]) ||
    extractSpecValue(plainText, ["品牌"]);
  const shopName =
    extractFirstMatch(html, [/"shopName"\s*:\s*"([^"]+)"/i, /店铺[：:]\s*([^<\n\r]+)/i]) || "京东店铺";
  const material = extractSpecValue(plainText, ["材质", "面料", "皮质"]);
  const color = extractSpecValue(plainText, ["颜色", "颜色分类"]);
  const size = extractSpecValue(plainText, ["尺寸", "规格", "长度"]);
  const func = inferFunction(plainText, title);

  return {
    platform: context.platform || "京东",
    keyword: context.keyword || "",
    secondary_keyword: context.secondaryKeyword || "",
    product_title: title || normalizedUrl,
    brand,
    shop_name: shopName,
    price,
    price_source: price ? "京东价格接口" : "未获取到价格",
    image_source: imageCandidates[0] ? "商品页源码解析" : "未解析到主图",
    source_confidence: imageCandidates[0] || price ? "较高" : "中",
    capture_method: "本地服务直连采集",
    main_image_hint: imageCandidates[0] ? "已从商品页源码解析主图" : "商品页源码未解析到主图",
    main_image_url: imageCandidates[0] || "",
    image_downloaded: false,
    image_download_name: "",
    image_downloaded_at: "",
    material,
    color,
    size,
    function: func,
    product_url: normalizedUrl,
    page_number: String(context.pageNumber || ""),
    rank_on_page: String(context.rankOnPage || ""),
    first_discovered_at: discoveredAt,
    last_updated_at: new Date().toISOString(),
    notes: "通过本地服务直连抓取，未依赖 Codex Chrome 扩展。"
  };
}

function makeJobId() {
  return `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getJobPaths(jobId) {
  const dir = path.join(jobsDir, jobId);
  return {
    dir,
    request: path.join(dir, "request.json"),
    status: path.join(dir, "status.json"),
    result: path.join(dir, "result.json")
  };
}

async function writeJson(filePath, payload) {
  await fs.writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");
}

async function readJson(filePath) {
  const text = await fs.readFile(filePath, "utf8");
  return JSON.parse(text);
}

async function createChromeCollectionJob(config) {
  const jobId = makeJobId();
  const paths = getJobPaths(jobId);
  const createdAt = new Date().toISOString();
  const requestPayload = {
    jobId,
    createdAt,
    mode: "chrome",
    targetUrl: config.targetUrl,
    platform: config.platform || "",
    keyword: config.keyword || "",
    secondaryKeyword: config.secondaryKeyword || "",
    scope: config.scope || "",
    limit: config.limit || 50,
    fields: config.fields || [],
    note: "Use the logged-in Chrome page as the collection target and write the result back to result.json."
  };
  const statusPayload = {
    jobId,
    status: "queued",
    createdAt,
    updatedAt: createdAt,
    message: "Chrome collection job has been queued. A Chrome executor should pick it up.",
    progress: 0
  };

  await fs.mkdir(paths.dir, { recursive: true });
  await writeJson(paths.request, requestPayload);
  await writeJson(paths.status, statusPayload);
  await writeJson(path.join(jobsDir, "latest.json"), { jobId, updatedAt: createdAt });

  return { jobId, paths, requestPayload, statusPayload };
}

async function readJobEnvelope(jobId) {
  const paths = getJobPaths(jobId);
  const [request, status, result] = await Promise.all([
    readJson(paths.request),
    readJson(paths.status),
    fs
      .access(paths.result)
      .then(() => readJson(paths.result))
      .catch(() => null)
  ]);
  return { paths, request, status, result };
}

async function runHtmlCollection(targetUrl, limit) {
  const html = await fetchUrl(targetUrl);
  const title = extractTitle(html);
  const productLinks = extractProductLinks(html, limit);
  const imageCandidates = extractImageCandidates(html).slice(0, 12);
  const mode = /item\.jd\.com\/\d+\.html/i.test(targetUrl) ? "product" : "list";
  const discoveredAt = new Date().toISOString();
  let records = [];

  if (mode === "product") {
    records = [await collectJdProductRecord(targetUrl, { discoveredAt })];
  } else if (productLinks.length) {
    const collected = await mapWithConcurrency(productLinks, 5, (link, index) =>
      collectJdProductRecord(link, {
        discoveredAt,
        pageNumber: 1,
        rankOnPage: index + 1
      })
    );
    records = collected.filter(item => item?.product_url);
  }

  return {
    ok: true,
    targetUrl,
    mode,
    title,
    limit,
    collectedAt: new Date().toISOString(),
    productCount: productLinks.length,
    productLinks,
    imageCandidateCount: imageCandidates.length,
    imageCandidates,
    textPreview: extractTextPreview(html),
    records
  };
}

async function serveStatic(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const filePath = path.join(previewDir, safePath);
  if (!filePath.startsWith(previewDir)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    const targetPath = stat.isDirectory() ? path.join(filePath, "index.html") : filePath;
    const content = await fs.readFile(targetPath);
    const ext = path.extname(targetPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(content);
  } catch {
    sendText(res, 404, "Not Found");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      res.end();
      return;
    }

    if (url.pathname === "/api/health") {
      sendJson(res, 200, {
        ok: true,
        service: "local-preview-runtime",
        mode: "preview+proxy+job-queue",
        chromeBridge: "pending",
        runtimeDir: runtimeDir
      });
      return;
    }

    if (url.pathname === "/api/runtime-capabilities") {
      sendJson(res, 200, {
        ok: true,
        executionModes: [
          {
            id: "chrome",
            label: "Chrome logged-in page",
            available: false,
            status: "pending_bridge",
            description:
              "The UI can create a Chrome collection job now. A Chrome executor still needs to pick up the queued job."
          },
          {
            id: "html",
            label: "Local page fetch",
            available: true,
            status: "ready",
            description: "Uses the local service to fetch the target page source directly."
          }
        ]
      });
      return;
    }

    if (url.pathname === "/api/jd-image") {
      const productUrl = url.searchParams.get("productUrl");
      if (!productUrl) {
        sendJson(res, 400, { error: "Missing productUrl" });
        return;
      }

      const html = await fetchUrl(productUrl);
      const images = extractImageCandidates(html);
      if (!images.length) {
        sendJson(res, 404, { error: "No JD image found from product page source" });
        return;
      }

      sendJson(res, 200, {
        productUrl,
        imageUrl: images[0],
        images,
        source: "Local service auto-parsed the JD product page",
        hint: "Scanned the product page source and returned the first JD image candidate."
      });
      return;
    }

    if (url.pathname === "/api/download-image") {
      const imageUrl = url.searchParams.get("url");
      if (!imageUrl) {
        sendJson(res, 400, { error: "Missing url" });
        return;
      }

      const response = await fetchUrl(imageUrl, true);
      const contentType = response.headers.get("content-type") || "image/jpeg";
      const buffer = Buffer.from(await response.arrayBuffer());
      res.writeHead(200, {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store"
      });
      res.end(buffer);
      return;
    }

    if (url.pathname === "/api/collect") {
      const targetUrl = url.searchParams.get("targetUrl");
      const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit")) || 50));
      const executionMode = url.searchParams.get("executionMode") || "chrome";
      const platform = url.searchParams.get("platform") || "";
      const keyword = url.searchParams.get("keyword") || "";
      const secondaryKeyword = url.searchParams.get("secondaryKeyword") || "";
      const scope = url.searchParams.get("scope") || "";

      if (!targetUrl) {
        sendJson(res, 400, { error: "Missing targetUrl" });
        return;
      }

      if (executionMode === "chrome") {
        const job = await createChromeCollectionJob({
          targetUrl,
          limit,
          platform,
          keyword,
          secondaryKeyword,
          scope
        });
        sendJson(res, 202, {
          ok: true,
          queued: true,
          executionMode: "chrome",
          jobId: job.jobId,
          targetUrl,
          limit,
          createdAt: job.requestPayload.createdAt,
          status: job.statusPayload.status,
          statusMessage: job.statusPayload.message,
          jobRequestFile: job.paths.request,
          jobStatusFile: job.paths.status,
          nextStep:
            "Pick up this queued job with the Chrome collector and write the result back through /api/collect-result."
        });
        return;
      }

      const payload = await runHtmlCollection(targetUrl, limit);
      sendJson(res, 200, { ...payload, executionMode: "html" });
      return;
    }

    if (url.pathname === "/api/collect-status") {
      const jobId = url.searchParams.get("jobId");
      if (!jobId) {
        sendJson(res, 400, { error: "Missing jobId" });
        return;
      }

      const envelope = await readJobEnvelope(jobId);
      sendJson(res, 200, {
        ok: true,
        jobId,
        request: envelope.request,
        status: envelope.status,
        result: envelope.result
      });
      return;
    }

    if (url.pathname === "/api/collect-result" && req.method === "POST") {
      const payload = await parseJsonBody(req);
      const jobId = payload.jobId;
      if (!jobId) {
        sendJson(res, 400, { error: "Missing jobId" });
        return;
      }

      const paths = getJobPaths(jobId);
      await fs.mkdir(paths.dir, { recursive: true });
      const updatedAt = new Date().toISOString();
      const statusPayload = {
        jobId,
        status: payload.status || "completed",
        updatedAt,
        progress: payload.progress ?? 100,
        message: payload.message || "Collection result has been written back."
      };
      await writeJson(paths.status, statusPayload);
      await writeJson(paths.result, {
        jobId,
        updatedAt,
        executionMode: payload.executionMode || "chrome",
        summary: payload.summary || {},
        records: payload.records || [],
        raw: payload.raw || {}
      });
      sendJson(res, 200, { ok: true, jobId, updatedAt });
      return;
    }

    await serveStatic(url.pathname, res);
  } catch (error) {
    sendJson(res, 500, { error: error.message });
  }
});

await ensureRuntimeDirs();

server.listen(port, host, () => {
  console.log(`Local preview server running at http://${host}:${port}/`);
});
