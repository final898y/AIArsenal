---
id: "hccg-scraper-ext"
title: "新竹市府新聞擷取器 (HCCG Scraper)"
version: "1.1.0"
type: "extension"
category: "productivity"
tags:
  - chrome-extension
  - web-scraper
  - hccg
  - municipal-news
  - corpus-collection
target_platform: "chrome-extension"
author: "AIArsenal"
created_at: "2026-11-29"
updated_at: "2026-11-29"
summary: "專為新竹市政府全球資訊網 (hccg.gov.tw) 設計的市政新聞擷取擴充套件，支援列表頁批次抓取內文、自動辨識五大新聞分類與限量增量匯出 JSON。"
---

# 新竹市府新聞擷取器 (HCCG Scraper)

> **摘要與用途說明**
> 透過 Chrome Extension Manifest V3 在新竹市政府全球資訊網 (`hccg.gov.tw`) 頁面中自動辨識「新聞列表頁」或「新聞內頁」，一鍵擷取結構化標題、摘要、內文、發布單位／日期與圖說，並可直接匯入 [`draft-hccg-press-release`](../../skills/draft-hccg-press-release/SKILL.md) Skill 進行語料同步。

---

## 1. 核心功能 (Key Features)

- **雙頁面自動偵測 (Page Type Detection)**：自動識別目前分頁為列表頁 (`.list_group .list ul li`) 或新聞內頁 (`.detail`)。
- **五大新聞分類自動標記 (Auto Category Tagging)**：依據網址參數 `selectArticleType` 自動辨識並注入 `articleTypeId` 與 `articleTypeName`：
  - `9`：做好準備
  - `14`：特色專題
  - `15`：施政亮點
  - `16`：市政資訊
  - `17`：活動快訊
- **限量增量抓取 (Bounded Batch Scraping)**：可指定「請求間隔 (ms)」與「最多抓取筆數」（例如定期更新僅抓列表前 5 或 10 筆），降低網站負擔。
- **自動分類命名匯出**：下載 JSON 時會自動以 `<分類名稱>-YYYY-MM-DD.json` 命名（如 `市政資訊-2026-11-29.json`）。

---

## 2. 權限聲明 (Permissions)

| 權限 / 範圍 | 用途說明 |
| :--- | :--- |
| `activeTab` | 僅在使用者點擊擴充套件圖示時讀取目前分頁網址與執行指令碼。 |
| `scripting` | 將 DOM 擷取函式 `extractFromDom` 注入目前分頁讀取列表與新聞區塊。 |
| `https://www.hccg.gov.tw/*`, `http://www.hccg.gov.tw/*` | 限縮僅於新竹市政府官網執行列表連結的批次 `fetch` 擷取，不存取其他任何網域。 |

---

## 3. 安裝與搭配 Skill 更新步驟 (Installation & Corpus Sync)

1. 開啟 Chrome 瀏覽器造訪 `chrome://extensions/`，啟用右上角**「開發人員模式」**。
2. 點選**「載入未封裝項目」**，選擇 `browser-extensions/hccg-scraper-ext` 資料夾。
3. 前往新竹市政府全球資訊網各新聞分類列表頁，設定「最多抓取筆數」後點擊**「批次抓全部內頁」**並**「下載 JSON」**。
4. 回到本倉庫執行同步腳本，將新抓回的 JSON 增量合併至 Skill 語料庫並重新萃取摘要：
   ```powershell
   python skills/draft-hccg-press-release/scripts/sync_corpus.py import "<下載的JSON路徑>"
   ```

---

## 4. 版本歷史與變更記錄 (Changelog)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `1.1.0` | `2026-11-29` | 新增 `selectArticleType` 五大分類自動辨識、匯出自動命名與「最多抓取筆數」限制欄位，補齊標準 `README.md` | 配合 `draft-hccg-press-release` Skill 定期增量更新流程，省去手動重新命名與全量重抓。 |
| `1.0.0` | `2026-11-29` | 初版實作 | 完成列表頁偵測、內頁 `.detail` 解析、批次抓取與 JSON 複製／下載功能。 |
