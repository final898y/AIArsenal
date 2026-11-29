const scrapeBtn = document.getElementById("scrapeBtn");
const batchBtn = document.getElementById("batchBtn");
const stopBtn = document.getElementById("stopBtn");
const delayInput = document.getElementById("delayInput");
const limitInput = document.getElementById("limitInput");
const progressBar = document.getElementById("progressBar");
const progressLabel = document.getElementById("progressLabel");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");
const statusText = document.getElementById("statusText");
const pageTypeBadge = document.getElementById("pageTypeBadge");
const countLabel = document.getElementById("countLabel");
const resultPreview = document.getElementById("resultPreview");

let latestData = null;
let detectedListItems = [];
let detectedTypeInfo = { id: "", name: "" };
let isBatchRunning = false;
let stopRequested = false;

const ARTICLE_TYPES = {
  "9": "做好準備",
  "14": "特色專題",
  "15": "施政亮點",
  "16": "市政資訊",
  "17": "活動快訊",
};

function detectArticleType(urlStr) {
  if (!urlStr) return { id: "", name: "" };
  try {
    const id = new URL(urlStr).searchParams.get("selectArticleType") || "";
    return { id, name: ARTICLE_TYPES[id] || "" };
  } catch {
    return { id: "", name: "" };
  }
}

function cleanText(text) {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toAbsUrl(href, baseOrigin) {
  if (!href) return "";
  try {
    return new URL(href.trim(), baseOrigin).toString();
  } catch {
    return href.trim();
  }
}

/**
 * 解析新聞內頁 Document（共用：目前分頁與批次 fetch 皆可呼叫）
 */
function parseArticleDocument(doc, pageUrl) {
  const origin = new URL(pageUrl).origin;
  const detail = doc.querySelector(".detail");
  if (!detail) {
    return null;
  }

  const title = cleanText(detail.querySelector(".d_title")?.textContent);

  const summaryEl = detail.querySelector(".d_sumary");
  let summary = "";
  if (summaryEl) {
    const clone = summaryEl.cloneNode(true);
    clone.querySelectorAll(".quotea").forEach((el) => el.remove());
    summary = (clone.textContent ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n");
  }

  const editorEl = detail.querySelector(".d_sub .editor");
  let content = "";
  if (editorEl) {
    const clone = editorEl.cloneNode(true);
    clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    content = (clone.textContent ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n\n");
  }

  const info = {};
  detail.querySelectorAll(".info p").forEach((p) => {
    const raw = cleanText(p.textContent);
    const idx = raw.indexOf("：");
    if (idx !== -1) {
      info[raw.slice(0, idx).trim()] = raw.slice(idx + 1).trim();
    }
  });

  const images = Array.from(doc.querySelectorAll(".notes .list_pic ul li"))
    .map((li) => {
      const img = li.querySelector("img[src]");
      if (!img) return null;
      const caption = cleanText(
        li.querySelector(".info p.subject")?.textContent,
      );
      return {
        url: toAbsUrl(img.getAttribute("src"), origin),
        caption,
      };
    })
    .filter(Boolean);

  return {
    title,
    summary,
    content,
    info,
    images,
  };
}

/**
 * 注入到目標分頁執行的擷取函式
 */
function extractFromDom() {
  const origin = window.location.origin;
  const pageUrl = window.location.href;
  const normalizeSpaces = (str) => (str ?? "").replace(/\s+/g, " ").trim();
  const resolveUrl = (href) => {
    if (!href) return "";
    try {
      return new URL(href.trim(), origin).toString();
    } catch {
      return href.trim();
    }
  };

  // 1. 判斷是否為新聞內頁
  const detail = document.querySelector(".detail");
  if (detail) {
    const title = normalizeSpaces(
      detail.querySelector(".d_title")?.textContent,
    );

    const summaryEl = detail.querySelector(".d_sumary");
    let summary = "";
    if (summaryEl) {
      const clone = summaryEl.cloneNode(true);
      clone.querySelectorAll(".quotea").forEach((el) => el.remove());
      summary = (clone.textContent ?? "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n");
    }

    const editorEl = detail.querySelector(".d_sub .editor");
    let content = "";
    if (editorEl) {
      const clone = editorEl.cloneNode(true);
      clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
      content = (clone.textContent ?? "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n\n");
    }

    const info = {};
    detail.querySelectorAll(".info p").forEach((p) => {
      const raw = normalizeSpaces(p.textContent);
      const idx = raw.indexOf("：");
      if (idx !== -1) {
        info[raw.slice(0, idx).trim()] = raw.slice(idx + 1).trim();
      }
    });

    const images = Array.from(
      document.querySelectorAll(".notes .list_pic ul li"),
    )
      .map((li) => {
        const img = li.querySelector("img[src]");
        if (!img) return null;
        const caption = normalizeSpaces(
          li.querySelector(".info p.subject")?.textContent,
        );
        return {
          url: resolveUrl(img.getAttribute("src")),
          caption,
        };
      })
      .filter(Boolean);

    return {
      type: "article",
      sourceUrl: pageUrl,
      scrapedAt: new Date().toISOString(),
      data: {
        title,
        summary,
        content,
        info,
        images,
      },
    };
  }

  // 2. 判斷是否為列表頁
  const listItems = Array.from(
    document.querySelectorAll(".list_group .list ul li"),
  );
  if (listItems.length > 0) {
    const items = listItems
      .map((li) => {
        const a = li.querySelector("a[href]");
        if (!a) return null;

        const href = a.getAttribute("href")?.trim();
        const subjectText = normalizeSpaces(
          a.querySelector("p.subject")?.textContent,
        );
        const title = subjectText || normalizeSpaces(a.getAttribute("title"));
        const meta = Array.from(a.querySelectorAll(".info p"))
          .map((p) => normalizeSpaces(p.textContent))
          .filter(Boolean);

        return {
          title,
          url: resolveUrl(href),
          meta,
        };
      })
      .filter(Boolean);

    return {
      type: "list",
      sourceUrl: pageUrl,
      scrapedAt: new Date().toISOString(),
      data: items,
    };
  }

  return {
    type: "unknown",
    sourceUrl: pageUrl,
    scrapedAt: new Date().toISOString(),
    data: null,
  };
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function updateBadge(type) {
  pageTypeBadge.className = "badge";
  if (type === "list") {
    pageTypeBadge.textContent = "列表頁";
    pageTypeBadge.classList.add("list");
  } else if (type === "article") {
    pageTypeBadge.textContent = "新聞內頁";
    pageTypeBadge.classList.add("article");
  } else {
    pageTypeBadge.textContent = "未辨識";
  }
}

function renderResult(payload, countText) {
  latestData = payload;
  resultPreview.textContent = JSON.stringify(payload, null, 2);
  countLabel.textContent = countText;
  copyBtn.disabled = false;
  downloadBtn.disabled = false;
}

function setBatchUiState(running) {
  isBatchRunning = running;
  scrapeBtn.disabled =
    running ||
    (detectedListItems.length === 0 &&
      pageTypeBadge.textContent !== "新聞內頁");
  batchBtn.disabled = running || detectedListItems.length === 0;
  stopBtn.disabled = !running;
  delayInput.disabled = running;
  limitInput.disabled = running;
}

async function initPopup() {
  const tab = await getActiveTab();
  if (!tab?.id || !tab.url) {
    statusText.textContent = "無法取得目前分頁資訊。";
    return;
  }

  if (!tab.url.includes("hccg.gov.tw")) {
    updateBadge("unknown");
    statusText.textContent =
      "請先切換至新竹市政府全球資訊網（hccg.gov.tw）頁面。";
    return;
  }

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractFromDom,
    });

    updateBadge(result?.type);
    detectedTypeInfo = detectArticleType(tab.url);
    const typeLabel = detectedTypeInfo.name ? `【${detectedTypeInfo.name}】` : "";
    if (result?.type === "list") {
      detectedListItems = result.data.filter((item) => Boolean(item.url));
      progressBar.max = detectedListItems.length || 1;
      progressBar.value = 0;
      progressLabel.textContent = `0 / ${detectedListItems.length}`;
      statusText.textContent = `${typeLabel}偵測到列表頁（共 ${detectedListItems.length} 筆連結），可擷取列表或批次抓內頁。`;
      scrapeBtn.disabled = false;
      batchBtn.disabled = detectedListItems.length === 0;
    } else if (result?.type === "article") {
      statusText.textContent = `${typeLabel}偵測到新聞內頁，點擊「擷取目前頁面」即可匯出。`;
      scrapeBtn.disabled = false;
      batchBtn.disabled = true;
    } else {
      statusText.textContent = "目前在 hccg.gov.tw，但未找到列表或內文區塊。";
    }
  } catch (err) {
    statusText.textContent = `頁面檢查失敗：${cleanText(err.message)}`;
  }
}

scrapeBtn.addEventListener("click", async () => {
  const tab = await getActiveTab();
  if (!tab?.id) return;

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractFromDom,
    });

    if (!result || result.type === "unknown") {
      statusText.textContent = "無法擷取此頁面內容。";
      return;
    }

    const typeInfo = detectArticleType(result.sourceUrl);
    if (typeInfo.id) {
      result.articleTypeId = typeInfo.id;
      result.articleTypeName = typeInfo.name;
    }

    if (result.type === "list") {
      renderResult(result, `${result.data.length} 筆`);
      statusText.textContent = `已擷取 ${result.data.length} 筆連結資料。`;
    } else {
      renderResult(result, "1 篇");
      statusText.textContent = "已擷取新聞內文資料。";
    }
  } catch (err) {
    statusText.textContent = `擷取發生錯誤：${cleanText(err.message)}`;
  }
});

batchBtn.addEventListener("click", async () => {
  if (isBatchRunning || detectedListItems.length === 0) return;

  const tab = await getActiveTab();
  const delayMs = Math.max(200, Number(delayInput.value) || 800);
  const maxItems = Number(limitInput.value);
  const total =
    maxItems > 0
      ? Math.min(maxItems, detectedListItems.length)
      : detectedListItems.length;
  const typeInfo = detectArticleType(tab?.url);

  stopRequested = false;
  setBatchUiState(true);
  progressBar.max = total;
  progressBar.value = 0;
  progressLabel.textContent = `0 / ${total}`;

  const articles = [];
  const errors = [];

  for (let i = 0; i < total; i++) {
    if (stopRequested) {
      statusText.textContent = `已停止批次抓取（已完成 ${i} / ${total} 篇）。`;
      break;
    }

    const item = detectedListItems[i];
    statusText.textContent = `正在抓取 (${i + 1}/${total})：${item.title || item.url}`;

    try {
      const resp = await fetch(item.url, { credentials: "include" });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const html = await resp.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const parsed = parseArticleDocument(doc, item.url);

      if (!parsed) {
        throw new Error("找不到 .detail 內文區塊");
      }

      articles.push({
        listTitle: item.title,
        listMeta: item.meta,
        url: item.url,
        ...parsed,
      });
    } catch (err) {
      errors.push({
        title: item.title,
        url: item.url,
        error: cleanText(err.message),
      });
    }

    const doneCount = i + 1;
    progressBar.value = doneCount;
    progressLabel.textContent = `${doneCount} / ${total}`;

    const batchPayload = {
      type: "batch_articles",
      articleTypeId: typeInfo.id,
      articleTypeName: typeInfo.name,
      sourceUrl: tab?.url ?? "",
      scrapedAt: new Date().toISOString(),
      totalFound: detectedListItems.length,
      requestedLimit: total,
      successCount: articles.length,
      errorCount: errors.length,
      articles,
      errors,
    };
    renderResult(batchPayload, `${articles.length} 篇成功`);

    if (!stopRequested && i < total - 1) {
      await sleep(delayMs);
    }
  }

  setBatchUiState(false);
  if (!stopRequested) {
    statusText.textContent = `批次完成：成功 ${articles.length} 篇、失敗 ${errors.length} 篇。`;
  }
});

stopBtn.addEventListener("click", () => {
  if (!isBatchRunning) return;
  stopRequested = true;
  stopBtn.disabled = true;
  statusText.textContent = "正在停止，等待目前請求結束...";
});

copyBtn.addEventListener("click", async () => {
  if (!latestData) return;
  await navigator.clipboard.writeText(JSON.stringify(latestData, null, 2));
  statusText.textContent = "已複製 JSON 至剪貼簿。";
});

downloadBtn.addEventListener("click", () => {
  if (!latestData) return;
  const blob = new Blob([JSON.stringify(latestData, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dateOnly = stamp.slice(0, 10);
  a.href = url;
  a.download = latestData.articleTypeName
    ? `${latestData.articleTypeName}-${dateOnly}.json`
    : `hccg-${latestData.type}-${stamp}.json`;
  a.click();
  URL.revokeObjectURL(url);
  statusText.textContent = "已下載 JSON 檔案。";
});

initPopup();
