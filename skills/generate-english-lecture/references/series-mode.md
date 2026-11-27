# Series & Book Reading Mode Reference Manual (長篇書籍與系列連載疊加手冊)

> **本文件用途**：本手冊為**橫向疊加模組 (Horizontal Overlay)**，可與 `TOEIC`、`IELTS`、`TOEFL` 或 `General` 任一主軌道並行使用。當使用者逐章輸入書籍內容、系列課程或連續文章時，Agent 應加載本手冊，為講義加上完整路徑導航、跨章脈絡銜接與書籍總覽追蹤功能。

---

## 1. Series YAML Frontmatter 擴充規格

在原有的主軌道 YAML Frontmatter 中，額外加入以下系列專用欄位（**所有 Wikilink 鏈結必須使用 Obsidian Vault 完整相對路徑，嚴禁使用無路徑之短檔名**）：

```yaml
series: "[書名或系列名稱，如 Atomic Habits]"
series_type: "book"                  # book | course | article-series
chapter: 2                           # 整數序號，利於 Dataview 數值排序
chapter_title: "[本章英文或中文標題]"
moc: "[[<完整資料夾路徑>/00_<書名>_MOC]]"
previous: "[[<完整資料夾路徑>/Ch01_<上一章檔名>]]"  # 若為第 1 章則填 null
next: "[[<完整資料夾路徑>/Ch03_<下一章檔名>]]"      # 若未知或為最終章可預留格式或填 null
```

- **Tags 規範**：於原有 `tags` 陣列中追加：
  - `type/series-lecture`
  - `series/[kebab-case-書名]`（例如 `series/atomic-habits`）

> **⚠️ 完整路徑規範 (Full-Path Wikilink Mandate)**：
> 為避免 Obsidian 知識庫中因不同書籍皆有 `Ch01`、`Introduction` 等相同檔名而導致鏈結錯亂或破鏈 (Broken Links)，**所有 `moc`、`previous`、`next` 與導航列必須寫入完整路徑**，例如：
> `[[07_Books/Atomic_Habits/Ch01_The_Surprising_Power_of_Atomic_Habits|⬅️ 上一章：Ch01]]`
> *(若使用者未指定資料夾路徑，預設採用 `07_Books/<Book_Folder>/` 或依 `organize-english-vault` 分類路徑，並於 QA 欄位提醒使用者確認路徑)*

---

## 2. 講義結構疊加規範 (Structural Overlay)

啟用 Series 模式時，講義結構須加入以下三個增強區塊：

### A. 頂部與底部「完整路徑章節導航條」 (Sequential Navigation Bar)
置於 YAML 表頭下方（標題之後）與文末（QA 摘要之前），確保長篇閱讀時可隨時雙向跳轉：

```markdown
> 🧭 **章節導航**：[[<完整資料夾路徑>/Ch01_<上一章檔名>|⬅️ 上一章]] | [[<完整資料夾路徑>/00_<書名>_MOC|📚 書籍總覽 (MOC)]] | [[<完整資料夾路徑>/Ch03_<下一章檔名>|➡️ 下一章]]
```
*(若為第 1 章，左側改為 `🚫 已是第一章`)*

---

### B. 模組零：前情提要與脈絡銜接 (Context & Continuity Bridge)
*(自第 2 章起強制產出；第 1 章則簡述「全書核心主旨與作者背景」)*

- **上章核心回顧 (Previous Chapter Recap)**：以 2~3 句精煉總結上一章的關鍵論點或劇情發展（若在同一對話接續輸入，直接萃取前文；若為新開對話，依章節銜接段落推導或提示使用者可貼上上章摘要）。
- **人物 / 核心術語追蹤 (Key Entities & Terminology Tracker)**：列出貫穿本書、且於本章再度登場的重要概念、專有名詞或角色關係。

---

### C. 模組三強化：詞彙延續與復現標記 (Vocabulary Continuity)
在「模組三：核心詞彙與強搭配詞」中，區分詞彙的新舊屬性，避免重複教學同時強化間隔重複記憶：
- **🆕 本章新學詞 (New Core Vocabulary)**：維持標準 5 大欄位（IPA、詞性、英英釋義、2 組搭配詞、2 個情境例句），數量以補足 8~10 個為原則。
- **🔄 跨章復現詞 (Cross-Chapter Review)**：若某高價值詞彙於前章已詳細解說過、且於本章再次扮演關鍵角色，可另列於「跨章復現詞」小節，僅簡要標註 `[[<完整資料夾路徑>/Ch0X_<檔名>#模組三：核心詞彙|見 Ch0X 詳解]]` 與本章新語境用法，不佔用本章新詞名額。

---

## 3. 書籍總覽儀表板範本 (Book MOC Template)

當使用者首次輸入**第 1 章**（或明確要求建立總覽頁）時，於講義最後（或提示另存新檔）附帶提供該書的 **Book MOC (Map of Content)** 範本，檔案建議命名為 `<完整資料夾路徑>/00_<書名>_MOC.md`：

````markdown
---
title: "📚 書籍精讀總覽：[書名]"
category: Language
subcategory: English
type: moc
series: "[書名]"
status: reading
created: YYYY-MM-DD
tags:
  - lang/en
  - type/moc
  - series/[kebab-case-書名]
---

# 📚 [書名] — 全書精讀學習總覽 (Book MOC)

> **閱讀目標與書籍簡介**
> [簡述本書主題、目標難度與預計閱讀節奏]

## 📊 章節進度自動追蹤 (Dataview)

```dataview
TABLE WITHOUT ID
  link(file.link, "Ch." + chapter + " - " + chapter_title) AS "章節",
  exam AS "軌道",
  status AS "學習狀態",
  review AS "已複習",
  updated AS "最後更新"
FROM #series/[kebab-case-書名] AND -#type/moc
SORT chapter ASC
```

## 🧠 全書核心概念與高頻詞彙庫
- *(隨章節推進逐步彙整之關鍵思想與跨章術語)*
````
