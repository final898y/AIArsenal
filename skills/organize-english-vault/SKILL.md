---
name: "organize-english-vault"
id: "organize-english-vault"
title: "Obsidian 英文知識庫架構整理與 Frontmatter 稽核 Skill"
version: "1.0.0"
type: "skill"
category: "productivity"
tags:
  - obsidian
  - vault-management
  - frontmatter-audit
  - dataview
  - classification
target_platform: "general"
target_models:
  - "gemini-2.5-pro"
  - "gemini-2.0-flash"
  - "claude-3.5-sonnet"
author: "ai-arsenal"
created_at: "2026-11-14"
updated_at: "2026-11-14"
summary: "自動化檢測與規範化 Obsidian 英文筆記庫結構。稽核並修復筆記的 YAML Frontmatter、標準化標籤體系、將散落根目錄的筆記歸類至標準目錄，並確保 Dataview Dashboard 查詢正常。"
description: "Maintains and organizes the English Obsidian vault. Audits YAML frontmatter against vault schemas, standardizes nested tags, moves files to proper category folders (Grammar, Vocabulary, TOEIC, IELTS, Shadowing), generates Dataview queries, and updates dashboard indexes."
---

# Organize English Vault (Obsidian 英文知識庫架構整理與 Frontmatter 稽核)

> **摘要與用途說明**
> 維護 Obsidian 英文學習 Vault 的整潔度、結構一致性與資料可檢索性。
> 專門處理：
> 1. 散落於根目錄筆記的分類與歸檔。
> 2. 筆記 YAML Frontmatter 元數據 (Metadata) 補齊與正規化。
> 3. 雙鏈 (Wikilinks) 與 Dataview 屬性檢查。
> 4. 監控與維護 `00_Dashboard/English_Learning_Dashboard.md` 的索引完整性。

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
| 筆記範本庫 | `99_Templates/` | `TOEIC_Lecture_Template.md` 等 |

---

## 2. 標準 Frontmatter 稽核標準

每篇被整理的筆記必須具備以下核心欄位：

```yaml
---
title: "筆記名稱"
source: "來源網址或教材名稱"
category: Language
subcategory: English
exam: "TOEIC | IELTS | General"
level: "CEFR-B2 | CEFR-C1 | TOEIC-860+ | IELTS-7.5+"
topic: "主題領域"
status: "learning | review | mastered"
review: false
dataview: true
created: YYYY-MM-DD
updated: YYYY-MM-DD
tags:
  - lang/en
  - type/[grammar | vocabulary | lecture | essay | shadowing]
  - exam/[toeic | ielts | general]
  - topic/[具體主題]
---
```

---

## 3. 執行檢核清單 (Execution Checklist)

- [ ] 1. 掃描目標檔案，確認內容屬性（文法、單字、多益講義、雅思資料或跟讀文本）。
- [ ] 2. 檢查或補足 YAML Frontmatter（若缺漏 `dataview: true`、`exam` 或 `status` 則主動補齊）。
- [ ] 3. 使用絕對路徑移動檔案至規範資料夾（例如 `01_Grammar/` 或 `03_TOEIC/Lectures/`）。
- [ ] 4. 驗證 Obsidian 內部鏈結（Wikilinks）是否完好，避免破失鏈結 (Broken Links)。
- [ ] 5. 確認 Dashboard 查詢能正常涵蓋新整理的筆記。
