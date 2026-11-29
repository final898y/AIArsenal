---
name: "draft-hccg-press-release"
id: "draft-hccg-press-release"
title: "新竹市政府新聞稿撰寫與語料同步 Skill"
version: "1.0.0"
type: "skill"
category: "productivity"
tags:
  - hccg
  - press-release
  - government-pr
  - municipal-news
  - corpus-sync
target_platform: "general"
target_models:
  - "gemini-2.5-pro"
  - "gemini-2.0-flash"
author: "ai-arsenal"
created_at: "2026-11-29"
updated_at: "2026-11-29"
variables:
  - name: "source_material"
    description: "局處提供的業務資料、活動簡章、數據成果、會議紀錄或採訪重點"
    required: true
  - name: "article_type"
    description: "新聞分類（做好準備 / 市政資訊 / 施政亮點 / 活動快訊 / 特色專題），未指定時自動判斷"
    required: false
  - name: "mayor_quote_override"
    description: "本次新聞臨時指定之市長/副市長談話重點或新宣傳口號"
    required: false
summary: "依據新竹市政府五大市政新聞體例與雙軌更新語料庫（人工首長語錄覆寫層＋官網歷史新聞萃取摘要），將業務素材快速撰寫為合乎竹市府慣用規範的新聞稿，並支援定期增量更新語料與市長宣傳用語。"
description: "Drafts official Hsinchu City Government (HCCG) press releases across five municipal news categories (做好準備, 市政資訊, 施政亮點, 活動快訊, 特色專題) using a two-track updateable knowledge base (manual leadership/slogan override + automated corpus digest). Use when writing HCCG municipal press releases, adapting department notes into official news format, or updating mayor rhetoric, policy slogans, and scraped HCCG news corpora."
---

# Draft HCCG Press Release (新竹市政府新聞稿撰寫與語料同步 Skill)

> **摘要與用途說明**
> 專為撰寫「新竹市政府市政新聞稿」設計，內建官網五大分類寫作規範與**雙軌更新機制 (Two-Track Update Mechanism)**：將「現任首長稱謂、最新政治口號與市長語錄」抽離為最高優先權的人工覆寫層，並透過自動化腳本定期從新抓取的新聞 JSON 精煉語料摘要，兼顧寫作一致性與未來人事／口號更迭需求。

---

## 1. 權威來源與優先權鐵律 (Source-of-Truth Hierarchy)

撰寫新聞稿或更新語料時，必須嚴格遵守以下優先順序（由高至低），**不可讓歷史資料覆蓋最新設定**：

1. **使用者本次對話指定之內容**（臨時指定之首長講稿、新口號、業務事實與數據）。
2. **`references/leadership-and-slogans.md`（人工覆寫層）**：現任市長／副市長稱謂、禁用歷史稱謂清單、現行施政標語與自訂新增金句庫。
3. **`references/templates-by-type.md`（五大分類體例庫）**：新聞結構、標題公式、民國日期格式與發稿附屬欄位。
4. **`references/corpus-digest.md`（語料自動萃取摘要）**：由 `scripts/sync_corpus.py` 從 `data/*.json` 萃取的最新高頻句型、局處用語與近期範例。

> **嚴禁事項 (Negative Constraints)**
> - **禁止沿用過時首長職稱**：若 `data/*.json` 中含早期（如 114 年以前）之過時職稱（例如「代理市長」），撰寫新稿時**絕對禁止**引用，一律依 `leadership-and-slogans.md` 辦理。
> - **禁止憑空捏造數據與聯絡人**：金額、人次、日期、地點、法規字號與聯絡人電話若素材未提供，一律使用 `[待補充：...]` 佔位並於文末提示。
> - **禁止過多條列取代新聞敘事**：新聞稿內文應以流暢的完整段落為主（除緊急停班停課／多項異動資訊外），避免寫成條列式公文或活動簡章。

---

## 2. 雙模式執行流程 (Dual-Mode Workflow)

### 模式 A：撰寫新竹市政府新聞稿 (Draft Press Release)

```markdown
- [ ] 步驟 1：判別新聞分類（做好準備 / 市政資訊 / 施政亮點 / 活動快訊 / 特色專題）。若使用者未指定，依素材屬性自動對應並說明理由。
- [ ] 步驟 2：讀取 `references/leadership-and-slogans.md`（必讀），確認最新首長稱謂、禁用清單、可用施政標語及近期自訂金句。
- [ ] 步驟 3：讀取 `references/templates-by-type.md` 對應分類之結構藍圖與標題公式；若需參考特定局處近期用語，再按需讀取 `references/corpus-digest.md`。
- [ ] 步驟 4：盤點使用者提供之素材缺口（人事時地物、數據、引用講稿、聯絡窗口），區分「可撰寫事實」與「待補佔位項」。
- [ ] 步驟 5：依完整發稿結構產出：
      1. 3 組不同切角之建議標題（含 `竹市`／`竹市府` 與驚嘆號節奏）
      2. 網站摘要（約 140–180 字）
      3. 新聞稿全文（第 1 段全銜破題 ➔ 第 2 段首長/主責定調 ➔ 局處細節 ➔ 願景/資訊收尾）
      4. 附錄：建議圖說 (Captions) 與聯絡人佔位、待補資訊檢核清單
- [ ] 步驟 6：執行終稿品管（檢核 `今(X)日` 括號寫法、首見全稱與後續簡稱、數字逗號、未誤用過時稱謂）。
```

### 模式 B：更新新聞語料或市長用語 (Update Corpus & Rhetoric)

當使用者提供「新抓取的 JSON 檔案」、「新的市長講稿／口號」或要求「定期更新新聞」時：

1. **更新市長相關用語／口號／首長異動**：
   - 直接編輯 `references/leadership-and-slogans.md` 的第 1～4 節（尤其是「第 4 節：自訂新增市長語錄與最新宣傳用語」），並於第 5 節登錄更新日期與說明。
   - 若屬重大體制變更或年度換標語，建議同步將舊版摘要或用語留存紀錄。
2. **匯入擴充套件新抓回的 JSON（離線安全合併）**：
   ```powershell
   python skills/draft-hccg-press-release/scripts/sync_corpus.py import "<匯出檔案.json>"
   ```
   - 腳本會自動依 `articleTypeId` 或 `sourceUrl` 中的 `selectArticleType` 對應至 `data/<分類>.json`、依網址去重、按民國日期降冪排序，並重新生成 `references/corpus-digest.md`。
3. **直接從市府官網增量更新最新新聞（需於可連網環境執行）**：
   ```powershell
   python skills/draft-hccg-press-release/scripts/sync_corpus.py fetch --limit 15
   ```
   - 僅抓取尚未存在於 `data/*.json` 的新文章網址，完成後自動重產 `references/corpus-digest.md`，並於摘要中標記「新發現候選口號／用語提醒」，供使用者審閱後決定是否納入 `leadership-and-slogans.md`。

---

## 3. 輸入參數與指令支援 (Input Directives)

使用者可於提供業務素材時附加指令（未指定時由模型自動判斷）：

- `類型：做好準備 | 市政資訊 | 施政亮點 | 活動快訊 | 特色專題`
- `發言層級：市長 | 副市長 | 局處主述`（預設：依分類規則，活動/專題/亮點/準備優先帶入市長或指定副市長；市政資訊依事件層級彈性調整）
- `口號：[指定口號]`（強制將該標語自然融入導言或首長談話）
- `精簡模式`（若僅需純文字新聞稿，可省略標題變體與聯絡人佔位）

---

## 4. 品質檢核與常見錯誤防範 (Quality Gate & Mistakes to Avoid)

| 常見錯誤 | 錯誤範例 | 正確做法 |
| :--- | :--- | :--- |
| **誤用過時首長職稱** | 在 115 年以後新稿寫入「代理市長某某表示」 | 必查 `references/leadership-and-slogans.md` 現行首長與禁用清單 |
| **日期格式不符新聞慣例** | 寫成「今天（26日）」或「115年11月26日（今）」 | 採用標準括號記法：`今(26)日`、`明(27)日`、`昨(25)日`、`今(115)年` |
| **標題過度像公文主旨** | 「有關本府辦理某某成果市集活動一案」 | 採新聞吸睛公式：`[亮點鉤子]！竹市「[活動]」X/X登場 [核心賣點]` |
| **首見簡稱或稱謂前後混亂** | 第一段開頭直接寫「竹市府表示」，或首長全文都寫全名 | 內文首段先寫「新竹市政府」；首長首見寫「市長高虹安」，後續改「高市長」 |
| **把未知聯絡人編造出來** | 自行填寫「新聞聯絡人：王小明 03-5216121#999」 | 一律保留 `[業務聯絡人：姓名、分機待補]` 並於末段提示補件 |

---

## 5. 目錄檔案架構 (Skill Structure)

```text
skills/draft-hccg-press-release/
├── SKILL.md                              # 本核心規範檔案
├── data/                                 # 原始新聞 JSON 語料庫 (依五大分類存放)
│   ├── 做好準備.json
│   ├── 市政資訊.json
│   ├── 施政亮點.json
│   ├── 活動快訊.json
│   └── 特色專題.json
├── references/
│   ├── leadership-and-slogans.md         # [最高優先權] 現任首長、標語與自訂市長語錄庫
│   ├── templates-by-type.md              # 五大新聞分類結構藍圖與標題/發稿模板
│   └── corpus-digest.md                  # 由 sync_corpus.py 自動萃取之最新統計與範例摘要
└── scripts/
    └── sync_corpus.py                    # 語料匯入 (import)、增量抓取 (fetch) 與摘要生成 (digest)
```

---

## 6. 版本歷史與變更記錄 (Changelog & Diff History)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `1.0.0` | `2026-11-29` | 初版建立 | 彙整新竹市政府 5 大新聞分類共 69 篇實務語料，建立「人工覆寫層＋自動語料同步腳本」雙軌更新架構，防止跨期稱謂與過時宣傳口號污染新稿。 |
