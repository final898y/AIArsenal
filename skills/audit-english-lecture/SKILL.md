---
name: "audit-english-lecture"
id: "audit-english-lecture"
title: "英文學習筆記獨立複審與品管校正 Skill (Independent Multi-Archetype English Auditor)"
version: "2.1.1"
type: "skill"
category: "language"
tags:
  - english-audit
  - quality-assurance
  - multi-archetype
  - blind-testing
  - phonetics-check
  - grammar-fact-check
  - toeic
  - ielts
  - toefl
  - obsidian
  - proofreading
  - series-mode
target_platform: "general"
target_models:
  - "gemini-2.5-pro"
  - "gemini-2.0-flash"
  - "claude-3.5-sonnet"
author: "ai-arsenal"
created_at: "2026-11-27"
updated_at: "2026-12-02"
summary: "專為 generate-english-lecture v3.1.0 設計的獨立複審引擎。支援依筆記體裁（Lecture / Grammar / Vocab / Shadowing / Review-Output）動態切換稽核標準，透過全新上下文執行考題盲測、文法事實勘誤與舉一反三檢驗、IPA 連音校驗、搭配詞自然度審查、YAML 合規稽核，以及純 Markdown / Mermaid / Obsidian LaTeX Suite ($$) 零 HTML 語法淨化。"
description: "Independent quality auditor aligned with generate-english-lecture v3.0.0. Operates in a fresh context and adapts audit criteria by content archetype (Lecture, Grammar, Vocab, Shadowing, Review-Output) and exam track (TOEIC, IELTS, TOEFL, General), performing blind exam verification, grammar myth-busting checks, IPA/connected speech audits, collocation naturalness checks, and Obsidian YAML validation."
---

# Independent Multi-Archetype English Auditor (英文學習筆記獨立複審與品管校正)

> **核心定位與設計哲學 (`v2.0.0`)**
> 本 Skill 專為搭配 `generate-english-lecture` (`v3.0.0`) 使用而設計。
> 透過**開啟全新對話並呼叫本 Skill**，Agent 將化身為冷靜、嚴苛且不帶確認偏誤 (Confirmation Bias) 的獨立總編審官。
> **v2.0.0 關鍵升級**：嚴格區分「體裁 Archetype」與「考試軌道 Track」——**不再用文章精讀的標準（如必須有 8~10 單字或閱讀測驗）去誤殺文法筆記、詞彙辨析或跟讀講義**；相反地，若發現把文法教學硬塞成四不像精讀模板的情況，直接判定為體裁錯置缺陷。

---

## 1. 複審執行流程檢核清單 (Independent Audit Workflow)

接收到待審核的英文筆記（可選附原始素材或舊版講義）時，依序執行以下 6 個步驟：

```markdown
- [ ] 步驟 1【審核模式判別】：判定本次為「🅰️ 對照複審模式（成品 + 原文/舊講義）」或「🅱️ 獨立盲審模式（僅提供成品）」。
- [ ] 步驟 2【體裁與軌道雙維度識別】：讀取 YAML 中的 `tags`（`type/lecture` | `type/grammar` | `type/vocabulary` | `type/shadowing` | `type/mistake-log` | `type/essay`）與 `exam` 欄位，鎖定本次適用的稽核標準（並檢查是否有「體裁錯置、硬套文章模板」問題）。
- [ ] 步驟 3【練習題與遷移題盲測驗算 (關鍵步驟)】：**刻意遮蔽答案與詳解區塊**，親自盲答所有選擇題、改錯題、句型轉換題或語境選詞題，驗證答案唯一性與邏輯自洽。
- [ ] 步驟 4【體裁適配六大維度排查】：依對應體裁的檢查點，執行 YAML、內容保真／勘誤、語音／搭配詞、文法精確性、舉一反三深度與繁中在地化檢查。
- [ ] 步驟 5【編制診斷計分卡與缺陷清單】：將發現的問題依 `Critical` / `Major` / `Minor` 三級分類，產出結構化複審報告。
- [ ] 步驟 6【產出完整修正版筆記】：若存在 `Critical` 或 `Major` 級缺陷，直接產出 100% 修復完成、可直接覆蓋存檔的最終定稿。
```

---

## 2. 雙向審核模式與體裁適配稽核維度 (Modes & Archetype-Aware Dimensions)

### 2.1 審核模式判別

| 模式 | 輸入條件 | 核心稽核重點 |
| :--- | :--- | :--- |
| **🅰️ 對照複審模式 (Comparative Mode)** | 同時提供「成品筆記」與「原始語料 / 舊版講義」 | 1. **Lecture / Vocab**：核心原文或原清單單字是否忠實保留。<br>2. **既有講義重構 (`Refactor`)**：是否真正做到「閱讀動線優化、事實勘誤補正、知識擴充與舉一反三」，而非只是把舊講義硬塞進不相干的模板框裡。 |
| **🅱️ 獨立盲審模式 (Autonomous Mode)** | 僅提供「成品筆記」 | 以語言學真理、官方檢定標準、學習遷移效果與 Obsidian 規範進行獨立排查。 |

---

### 2.2 六大體裁適配稽核維度 (Six Archetype-Aware Dimensions)

#### 維度 1：YAML Frontmatter、體裁匹配度與 Obsidian 規範
- **格式合規**：`---` 正確閉合、無 Tab 縮排、`tags` 嚴格使用 `-`（嚴禁 `*`）。
- **體裁一致 (`Archetype-Tag Alignment`)**：檢查筆記實質內容與 `type/` 標籤是否一致（如文法教學應為 `type/grammar` 而非 `type/lecture`）；檢查是否出現**硬套精讀模組導致「四不像」**（例如文法筆記卻硬塞 8 個基礎單字卡片或無關的口說題）。
- **Series 連載規範（若適用）**：檢查 `series`, `series_type`, `chapter`, `chapter_title`, `moc`, `previous`, `next` 是否齊全，且所有 Wikilink 均為**完整 Vault 相對路徑**（嚴禁短檔名）。

#### 維度 2：內容真實性、詞彙／規則覆蓋度與事實勘誤
*(依體裁切換檢查重點)*
- **若為 `Lecture`**：核心詞彙是否達 8~10 個以上；IPA 音標是否精準；搭配詞是否符合母語者語料庫（嚴查中式搭配詞）；英英釋義是否吻合原文語境。
- **若為 `Grammar`**：規則陳述是否精確？**嚴查是否照搬傳統教學的「過度簡化／錯誤絕對化規則」而未勘誤**（如誤稱「`since` 只能接過去式」）；是否具備「例外邊界」與「母語負遷移陷阱 (L1 Interference)」。
- **若為 `Vocab`**：近義詞辨析是否清楚點出「語意邊界與搭配禁忌 (`❌`)」，而非僅給出幾乎一樣的中文翻譯；IPA 與詞性是否正確。
- **若為 `Shadowing` / `Review & Output`**：
  - `Shadowing`：確認已先附上**乾淨完整原文**供盲聽對照，再進入逐句節奏視覺譜；確認口語重點字音標精準，且文末附有**軌道詞彙備查表**與輕量語境小測驗供查詢延伸。
  - `Review & Output`：確認錯題原題幹重現準確無誤，並具同考點變體舉一反三。

#### 維度 3：語流連音、語音節奏與結構可讀性
- **適用 `Shadowing` / `Lecture (TOEIC, General)`**：
  - 檢查子音接母音 (`_`) 連音標記是否自然，排查「跨過明顯逗號停頓硬連」的錯誤。
  - 檢查美式閃音 (Flap T `/ɾ/`) 與弱讀 (`/ə/`) 是否標註於正確非重音位置。
  - 檢查節奏譜重音與語調箭頭 (`↗` `↘`) 是否符合資訊焦點。
- **適用 `Grammar` / `Vocab` / `Review`**：*(豁免連讀視覺譜檢查)*，改為審查**認知排版可讀性**（是否善用決策樹、Minimal Pairs 對比表、視覺重點標記，而非陷入冗長文字牆）。

#### 維度 4：考題唯一正解盲測與「舉一反三」遷移深度
*(本 Skill 最核心防線 — 審核官須先遮蔽解答再作答)*
- **盲測與雙解排查 (Ambiguity Check)**：任何選擇題若出現 2 個以上選項在文法與語意上皆可說得通，**立即判定為 `Critical` 重大缺陷**，強制改寫干擾項。
- **干擾項誘答力**：淘汰一眼就能看出拼字錯或太荒謬的無效選項。
- **舉一反三遷移力檢查（適用 `Grammar` / `Vocab` / `Review`）**：
  - `Grammar` 不可只有單純四選一，須檢查是否包含 **Minimal Pairs 語意對比**、**錯句診斷修復**或**結構改寫／造句遷移**。
  - `Mock Review` 須檢查是否設計了**同考點不同情境的變體題 (Isomorphic Variants)**，而非僅重複原題。

#### 維度 5：語法剖析正確性與體裁／軌道專精深度
- **語法解析驗算**：檢查主幹、從屬子句、先行詞、分詞主動/被動關係是否分析正確。
- **體裁與軌道邊界檢查**：
  - **`Lecture`**：確認已產出對應軌道（TOEIC / IELTS / TOEFL / General）的完整專屬模組。
  - **非 `Lecture` 體裁**：確認僅適度融入軌道考點視角（如 TOEIC Part 5 陷阱、IELTS GRA 升級），**沒有強行硬塞不相干的軌道模組**。

#### 維度 6：繁體中文在地化、Series 導航路徑與純淨語法健壯性
- **用語在地化**：替換非臺灣慣用語或簡體殘留（如「視頻」→ 影片、「信息」→ 資訊）。
- **Series 完整路徑檢查**：確認導航條使用完整 Vault 相對路徑，且第 2 章起具「模組零：前情提要」。
- **純淨語法白名單與零 HTML 稽核**：
  - **嚴禁任何 HTML 標籤**：排查並清除 `<br>`、`<details>`、`<summary>`、`<span>`、`<div>`、`<u>`、`<mark>`、`<table>` 等 HTML 殘留。折疊解答須改為 Obsidian Callout（`> [!info]-`）；表格換行須改為分號（`；`）或拆列；高亮改用 `**粗體**` 或 `==高亮==`。
  - **Mermaid 語法檢查**：確認圖表節點內無 `<br>` 等 HTML 標籤，且含括號之節點文字已加引號。
  - **Obsidian LaTeX Suite 規範檢查**：確認僅於確有必要時使用 LaTeX（一般箭頭或符號應直接使用 Unicode `→`），且所有 LaTeX 公式皆統一以 `$$...$$` 框住（嚴禁使用單 `$...$` 或 `\(...\)` / `\[...\]`）。
- **排版健壯性**：確認標題層級連貫、表格欄數對齊、Callout 語法正確無誤。

---

## 3. 缺陷嚴重度分級標準 (Defect Severity Classification)

| 等級 | 定義與判定標準 | 處置要求 |
| :--- | :--- | :--- |
| 🔴 **Critical (嚴重缺陷)** | 考題雙解或無解、答案給錯、**文法規則本身傳遞錯誤或未糾正原講義明顯誤區**、IPA 音標錯誤、體裁完全錯置（如文法教學硬套文章精讀致支離破碎）、YAML 損壞。 | **必須立即修復**，並產出完整修訂版筆記。 |
| 🟡 **Major (中度瑕疵)** | 搭配詞不道地（中式英文）、缺少「舉一反三」遷移練習或例外邊界、硬塞與體裁無關的軌道模組、連音或閃音違反語音規律、`Lecture` 核心詞彙低於 8 個、**夾雜 HTML 標籤（如 `<br>`、`<details>`）或未依 Obsidian LaTeX Suite 規範使用 `$$...$$`**。 | **建議修復**，並於修訂版筆記中補齊強化／淨化。 |
| 🟢 **Minor (輕微優化)** | 繁體中文譯文不夠流暢、微調表格與排版可讀性、補充更佳的對比例句或情境。 | 視情況於修訂版順手潤飾。 |

---

## 4. 輸出格式與複審報告範本 (Output Format & Template)

```markdown
# 英文學習筆記獨立複審報告 (Independent Audit Report)

## 一、 複審總評與計分卡 (Audit Scorecard)
- **審核模式**：[🅰️ 對照複審模式 | 🅱️ 獨立盲審模式]
- **識別體裁與軌道**：[Lecture / Grammar / Vocab / Shadowing / Review-Output] × [TOEIC / IELTS / TOEFL / General]
- **放行判定**：[✅ 通過 Pass | ⚠️ 有條件通過 Conditional Pass | ❌ 退回修訂 Needs Revision]
- **總審摘要**：[2~3 句話直指這份筆記的教學價值與最核心的硬傷]

| 稽核維度 | 評分 (1-5★) | 狀態 | 核心診斷簡述 |
| :--- | :---: | :---: | :--- |
| 1. YAML、體裁匹配與歸檔規範 | ★★★★★ | Pass | `type/grammar` 體裁匹配正確，標籤合規 |
| 2. 內容精確性、勘誤與詞彙/規則覆蓋 | ★★★☆☆ | Major | 原講義規則過度簡化處未補充例外條件 |
| 3. 語流連音 / 認知排版可讀性 | ★★★★★ | Pass | 決策樹與對比表清晰易讀 |
| 4. 考題唯一正解盲測與舉一反三力 | ★★☆☆☆ | Critical | 練習題第 2 題存在雙解，且缺乏句型改寫遷移題 |
| 5. 語法剖析與軌道視角適配度 | ★★★★★ | Pass | 精準融入 TOEIC Part 5 陷阱，無多餘灌水 |
| 6. 繁中在地化與 Markdown 健壯性 | ★★★★★ | Pass | 排版清晰，用語道地 |

---

## 二、 缺陷排查與修正對照表 (Defect & Correction Log)

| 編號 | 嚴重度 | 所在模組 | 問題描述與盲測/查核發現 | 具體修正方案 |
| :--- | :---: | :--- | :--- | :--- |
| #1 | 🔴 Critical | ... | ... | ... |

---

## 三、 完整訂正修訂版筆記 (Fully Corrected Output)

> *(若存在 Critical 或 Major 缺陷，於此處直接輸出 100% 修正完畢的完整 Obsidian Markdown 筆記)*
```

---

## 5. 版本歷史與變更記錄 (Changelog & Diff History)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `2.1.1` | 2026-12-02 | **補充 `Shadowing` 完整原文與軌道詞彙備查檢核** | 對齊 `generate-english-lecture v3.2.0` 之 `shadowing-mode.md` 更新，確認跟讀筆記先提供完整原文且文末含軌道單字備查與輕量測驗 |
| `2.1.0` | 2026-12-01 | **新增「純淨語法白名單與零 HTML 稽核」** | 對齊 `generate-english-lecture v3.1.0`，排查並清除 `<br>`、`<details>` 等 HTML 標籤，確保僅輸出純 Markdown（含 Callout 折疊）、Mermaid 與 Obsidian LaTeX Suite（`$$...$$`）語法 |
| `2.0.0` | 2026-11-30 | **升級為體裁適配複審引擎 (Archetype-Aware Auditing)** | 對齊 `generate-english-lecture v3.0.0`，依 `Lecture`/`Grammar`/`Vocab`/`Shadowing`/`Review-Output` 動態切換維度標準；新增「體裁錯置檢查」、「文法事實勘誤檢查」與「舉一反三遷移力檢查」，避免用精讀單字數量誤殺文法或跟讀筆記 |
| `1.1.0` | 2026-11-27 | 新增 Series 連載與完整路徑 Wikilink 稽核 | 配合 `v2.3.0` 加入 `series`/`chapter` 檢查與完整路徑驗證 |
| `1.0.0` | 2026-11-27 | 初版建立 | 建立考題盲測、IPA 校驗與六大維度複審 Skill |
