---
name: "organize-english-vault"
id: "organize-english-vault"
title: "Obsidian 英文知識庫架構整理與 Frontmatter 稽核 Skill"
version: "1.2.0"
type: "skill"
category: "productivity"
tags:
  - obsidian
  - vault-management
  - frontmatter-audit
  - dataview
  - classification
  - toefl
  - series-mode
  - wikilinks
target_platform: "general"
target_models:
  - "gemini-2.5-pro"
  - "gemini-2.0-flash"
  - "claude-3.5-sonnet"
author: "ai-arsenal"
created_at: "2026-11-14"
updated_at: "2026-11-30"
summary: "自動化檢測與規範化 Obsidian 英文筆記庫結構。對齊 generate-english-lecture v3.0.0 與 audit-english-lecture v2.0.0 規格，支援五大體裁（精讀/文法/辨析/跟讀/複盤輸出）與四軌（TOEIC/IELTS/TOEFL/General）標準歸檔、YAML Frontmatter 稽核、搬家後完整路徑 Wikilink 同步修復，並維護 Dataview Dashboard 查詢。"
description: "Maintains and organizes the English Obsidian vault aligned with generate-english-lecture v3.0.0 and audit-english-lecture v2.0.0. Audits YAML frontmatter schemas across 5 content archetypes and 4 exam tracks plus Series/Book chapters, moves files into standardized directories, updates full-path Wikilinks (moc, previous, next, and navigation bars) upon relocation, and verifies Dataview dashboards."
---

# Organize English Vault (Obsidian 英文知識庫架構整理與 Frontmatter 稽核)

> **摘要與用途說明**
> 維護 Obsidian 英文學習 Vault 的整潔度、結構一致性與資料可檢索性，並與 `generate-english-lecture` (`v3.0.0`) 及 `audit-english-lecture` (`v2.0.0`) 規範完全對齊。
> 專門處理：
> 1. 散落於根目錄或 `06_Raw_Inputs/` 之筆記分類與歸檔（涵蓋 TOEIC、IELTS、TOEFL、General 與長篇書籍 Series）。
> 2. 筆記 YAML Frontmatter 元數據 (Metadata) 補齊與正規化。
> 3. **搬家後完整路徑雙鏈 (Full-Path Wikilinks) 同步更新**，防止移動檔案造成導航條或 `previous`/`next` 破鏈 (Broken Links)。
> 4. 監控與維護 `00_Dashboard/English_Learning_Dashboard.md` 與各書籍 `MOC` 的 Dataview 索引完整性。

---

## 1. 目錄規範對照表 (Folder Hierarchy Mapping)

| 筆記類型 | 存放目錄路徑 | 範例檔案 |
| :--- | :--- | :--- |
| 總覽儀表板 | `00_Dashboard/` | `English_Learning_Dashboard.md` |
| 文法筆記 | `01_Grammar/` | `主詞動詞一致 (Subject-Verb Agreement).md` |
| 主題單字卡 | `02_Vocabulary/Thematic/` | `Visual Art and Architecture Vocabulary.md` |
| 搭配詞與辨析 | `02_Vocabulary/Collocations_Nuances/` | `【公司型態英文】company VS enterprise...md` |
| 多益精讀講義 | `03_TOEIC/Lectures/` | `2026.06.20 Unlock market insights with NotebookLM.md` |
| 多益文法題庫 | `03_TOEIC/Part5_Grammar_Vocab/` | `Part 5 易錯時態精選.md` |
| 多益閱讀解析 | `03_TOEIC/Part7_Reading/` | `Part 7 雙篇商務信函解析.md` |
| 多益模考檢討 | `03_TOEIC/Mock_Review/` | `2026-11-15 官方模考第4回檢討.md` |
| 雅思 Task 1 寫作 | `04_IELTS/Writing_Task1/` | `動態圖數據趨勢句型庫.md` |
| 雅思 Task 2 寫作 | `04_IELTS/Writing_Task2/` | `AI 與勞動市場論點庫.md` |
| 雅思口說題庫 | `04_IELTS/Speaking/` | `Part 2 描述難忘旅程語塊.md` |
| 雅思學術閱讀 | `04_IELTS/Academic_Reading/` | `氣候變遷與海洋酸化長文精讀.md` |
| 雅思聽力訓練 | `04_IELTS/Listening/` | `學術講座筆記法與干擾項排除.md` |
| 跟讀語音練習 | `05_Shadowing_Listening/` | `Anthropic eyes $30T in potential revenue.md` |
| 原始素材庫 | `06_Raw_Inputs/` | 尚未整理的 Youtube 逐字稿、Podcast 原稿 |
| **長篇書籍與連載** | `07_Books/<Book_Name>/` | `00_Atomic_Habits_MOC.md`、`Ch01_The_Surprising_Power.md` |
| **托福學術專區** | `08_TOEFL/Lectures/`<br>`08_TOEFL/Reading_Drills/`<br>`08_TOEFL/Academic_Discussion/` | `Volcanic_Ash_Climate_Lecture.md` |
| **通用精讀講義** | `09_General_Lectures/` | `CEFR-B2-C1 職場與生活通識精讀講義.md` |
| 筆記範本庫 | `99_Templates/` | `TOEIC_Lecture_Template.md`、`Book_MOC_Template.md` |

---

## 2. 標準 Frontmatter 稽核標準 (Aligned with v2.3.0)

### 2.1 基礎必備欄位
每篇被整理的講義筆記必須具備以下核心欄位（陣列符號強制使用 `-`，嚴禁使用 `*`）：

```yaml
---
title: "[模式識別] 精讀講義：[繁體中文精煉標題]"
aliases: []
source: "來源網址或教材名稱"
category: Language
subcategory: English
exam: "TOEIC | IELTS | TOEFL | General"
level: "TOEIC-860+ | IELTS-Band-7.5+ | TOEFL-100+ | CEFR-B2-C1"
topic: "主題領域"
status: "learning | review | mastered"
review: false
anki-ready: false
dataview: true
created: YYYY-MM-DD
updated: YYYY-MM-DD
tags:
  - lang/en
  - type/[grammar | vocabulary | lecture | essay | shadowing | series-lecture | moc]
  - exam/[toeic | ielts | toefl | general]
  - topic/[具體主題]
---
```

### 2.2 Series 書籍連載擴充欄位稽核
若筆記屬於書籍或系列連載（存放於 `07_Books/<Book_Name>/` 或具有 `series` 屬性），須額外檢查並補齊以下欄位，且**所有 Wikilink 必須為完整 Vault 相對路徑**：

```yaml
series: "[書名]"
series_type: "book"                  # book | course | article-series
chapter: 1                           # 整數，供 Dataview 數值排序
chapter_title: "[章節標題]"
moc: "[[07_Books/<Book_Name>/00_<Book_Name>_MOC]]"
previous: "[[07_Books/<Book_Name>/Ch0X_...]]" # 第 1 章則為 null
next: "[[07_Books/<Book_Name>/Ch0Y_...]]"
```
- 標籤必須包含 `type/series-lecture` 與 `series/[kebab-case-書名]`。

---

## 3. 執行檢核清單與搬遷修復規範 (Execution & Relocation Rules)

- [ ] **1. 屬性與軌道識別**：掃描目標檔案，確認內容屬性（文法、單字、TOEIC、IELTS、TOEFL、General 講義、跟讀文本或書籍連載章節）。
- [ ] **2. Frontmatter 正規化稽核**：補齊缺漏欄位（特別注意 `aliases`、`anki-ready`、`dataview: true`、`exam`、`level` 格式及 Series 欄位）；修正錯誤的 `*` 陣列符號為 `-`。
- [ ] **3. 規範化歸檔移動**：將散落檔案移動至對應資料夾（如 `07_Books/<Book_Name>/`、`08_TOEFL/Lectures/`、`09_General_Lectures/`）。
- [ ] **4. 完整路徑 Wikilink 同步修復（極重要）**：
  - 當檔案位置發生異動時，必須將該檔案內部的 `moc`、`previous`、`next` 及頂／底部「章節導航條」更新為**移動後的最新完整 Vault 路徑**。
  - 若為 Series 章節搬遷，須**同步檢查並更新前後鄰近章節**（如 `Ch01` 的 `next` 與 `Ch03` 的 `previous`）中的路徑指向，杜絕破鏈 (Broken Links) 與同名檔案衝突。
- [ ] **5. 儀表板與品質狀態檢核**：
  - 確認 `00_Dashboard/English_Learning_Dashboard.md` 與書籍 `00_<Book_Name>_MOC.md` 的 Dataview 查詢條件能正確涵蓋 `TOEFL`、`General` 與 `Series` 筆記。
  - 若發現講義缺乏「講義品質複審摘要 (QA Summary)」，於整理報告中提示使用者可透過 `audit-english-lecture` 執行獨立品質複審。

---

## 4. 版本歷史與變更記錄 (Changelog & Diff History)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `1.2.0` | 2026-11-30 | 對齊雙維度五大體裁架構 (`v3.0.0` / `v2.0.0`) | 明確校對文法 (`type/grammar`)、詞彙 (`type/vocabulary`)、跟讀 (`type/shadowing`)、錯題輸出 (`type/mistake-log`/`essay`) 與精讀 (`type/lecture`) 之目錄與標籤對應 |
| `1.1.0` | 2026-11-27 | 對齊四軌與 Series 連載規範、新增搬遷路徑修復 | 補齊 `07_Books/`、`08_TOEFL/`、`09_General_Lectures/` 目錄規範；更新 Frontmatter 欄位（含 `TOEFL`、`aliases`、`anki-ready` 及 Series 欄位）；新增搬移檔案後強制同步修復完整路徑 Wikilink 規則 |
| `1.0.0` | 2026-11-14 | 初版建立 | 建立 Obsidian 英文筆記庫目錄分類與基本 Frontmatter 稽核規範 |
