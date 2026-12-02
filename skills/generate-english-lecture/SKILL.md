---
name: "generate-english-lecture"
id: "generate-english-lecture"
title: "全方位英語學習筆記與講義生成引擎 (Universal Multi-Archetype & Multi-Track English Engine)"
version: "3.2.0"
type: "skill"
category: "language"
tags:
  - english-engine
  - multi-archetype
  - multi-track
  - human-in-the-loop
  - toeic
  - ielts
  - toefl
  - general-english
  - grammar
  - vocabulary
  - shadowing
  - progressive-disclosure
  - quality-assurance
  - handout-refactoring
  - series-mode
target_platform: "general"
target_models:
  - "gemini-2.5-pro"
  - "gemini-2.0-flash"
  - "claude-3.5-sonnet"
author: "ai-arsenal"
created_at: "2026-11-15"
updated_at: "2026-12-02"
summary: "雙維度英語學習筆記引擎。先判定學習體裁（精讀 Lecture / 文法 Grammar / 字彙辨析 Vocab / 跟讀 Shadowing / 錯題與輸出 Review-Output），再疊加考試視角（TOEIC/IELTS/TOEFL/General）與 Series 連載模式；內建「人為分流確認閘門」避免誤套模板，並於既有講義重構時強制執行勘誤補正、知識增量與舉一反三遷移設計。"
description: "Universal English study material engine using two-dimension progressive loading (5 content archetypes x 4 exam tracks + optional Series overlay) with a human-in-the-loop routing gate to prevent forcing non-passage handouts into passage templates, plus fact-checking, readability refactoring, and generative transfer drills."
---

# Universal Multi-Archetype & Multi-Track English Engine (全方位英語學習筆記與講義生成引擎)

> **核心定位與設計哲學 (`v3.0.0`)**
> 英文學習的不同需求（文章精讀、文法系統、字彙辨析、跟讀語流、錯題與寫作輸出）各自需要截然不同的知識架構，**嚴禁將所有素材一律硬套「單篇英文文章精讀模板」**。
> 本引擎採用 **雙維度漸進式加載 (Two-Dimension Progressive Disclosure)** 與 **人為分流確認閘門 (Human-in-the-Loop Routing Gate)**：
> 1. **第一維度 — 內容體裁 (`Archetype`)**：決定筆記骨架、歸檔資料夾、YAML `type` 標籤與學習驗收方式（5 大手冊位於 `references/modes/`）。
> 2. **第二維度 — 考試視角 (`Track`)**：決定目標考試難度與考點風味（`TOEIC` / `IELTS` / `TOEFL` / `General`，加上可選的 `Series` 疊加）。
> 3. **既有講義重構原則 (Refactor Value-Add)**：當輸入為既有講義或筆記時，**目標不是「拆解填表」**，而是 **「提升可讀性 + 勘誤與迷思破除 + 知識深度擴充 + 舉一反三遷移訓練」**。

---

## 1. 執行流程與雙維度載入檢核表 (Workflow & Progressive Loading)

處理輸入素材時，依序執行以下 5 個步驟：

```markdown
- [ ] 步驟 0【輸入偵測與人為分流閘門】：
      1. 偵測素材屬「🅰️ 生語料」或「🅱️ 既有講義／筆記」。
      2. 檢查使用者是否已顯式指定「體裁 + 軌道」。若邊界模糊或屬非精讀類既有講義（如文法教學、語錄逐字稿、詞彙比較、錯題），**立即觸發人為確認閘門，先問再寫**。
- [ ] 步驟 1【雙維度路由確認】：
      - 維度 1（體裁 Archetype）：`Lecture` | `Grammar` | `Vocab` | `Shadowing` | `Review & Output`
      - 維度 2（考試軌道 Track）：`TOEIC` | `IELTS` | `TOEFL` | `General`（+ 可選 `Series` 疊加）
- [ ] 步驟 2【按需載入雙維度手冊】（嚴禁一次讀取非相關手冊）：
      1. 必讀 1 份**體裁手冊**（決定模組骨架）：
         - `Lecture`         --> references/modes/lecture-mode.md
         - `Grammar`         --> references/modes/grammar-mode.md
         - `Vocab`           --> references/modes/vocab-nuance-mode.md
         - `Shadowing`       --> references/modes/shadowing-mode.md
         - `Review & Output` --> references/modes/review-output-mode.md
      2. 必讀 1 份**軌道手冊**（決定考試視角與語域）：
         - references/toeic-track.md | ielts-track.md | toefl-track.md | general-track.md
         - *(若為書籍/系列連載之精讀，額外讀取 references/series-mode.md)*
- [ ] 步驟 3【依體裁骨架產出並融入軌道視角】：
      - 嚴格遵守體裁手冊的**豁免條款**（例如 `Grammar` 模式不硬湊原文保留與 8~10 基礎字）。
      - 若為既有講義重構，執行**內容繼承 + 事實勘誤 + 知識增量 + 舉一反三練習**。
      - 寫入合規 YAML Frontmatter 與建議歸檔路徑。
- [ ] 步驟 4【二階段自我檢核】：依所選體裁對應之標準執行 Pass 2 審查，並於文末附上「品質複審摘要 (QA Summary)」。
```

---

## 2. 人為分流確認閘門與智慧路由 (Human-in-the-Loop Gate & Routing)

```mermaid
flowchart TD
    Start[接收素材與提示詞] --> CheckExplicit{使用者是否已明確指定體裁與用途?}
    
    CheckExplicit -- "是（如 [文法] / [跟讀] / 用托福模式精讀）" --> FastTrack[⚡ 快速通道：直接鎖定雙維度]
    CheckExplicit -- "否（未指定用途）" --> CheckAmbiguity{是否出現模糊或非文章精讀特徵?}
    
    CheckAmbiguity -- "純外文長篇文章/新聞/學術論文" --> FastTrack
    CheckAmbiguity -- "含大量中文講解、規則、既有講義、口語逐字稿或錯題" --> AskGate[🛑 人為分流確認閘門：用 ask_question 確認後再動筆]
    
    AskGate --> FastTrack
    FastTrack --> LoadDim1[步驟 2a: 載入體裁手冊 references/modes/*.md]
    FastTrack --> LoadDim2[步驟 2b: 載入考試軌道 references/*-track.md]
    LoadDim1 --> Build[步驟 3: 依體裁架構 + 軌道視角生成]
    LoadDim2 --> Build
    Build --> QA[步驟 4: 依體裁標準執行 Two-Pass QA]
```

### 2.1 何時必須觸發「人為分流確認閘門」？
當使用者**沒有明確指定體裁或目標資料夾**，且素材出現以下任一訊號時，Agent **禁止擅自套用 `Lecture` 精讀模板硬寫**，必須先使用 `ask_question`（或簡明選項）向使用者確認：

1. **偵測到大量中文講解、規則條列、公式或舊版講義**（例如貼入一篇文法教學、近義字比較文章或舊筆記）：
   - 詢問目標體裁（`文法系統重構 01_Grammar` / `詞彙辨析 02_Vocabulary` / `錯題檢討 Mock_Review` / `文章精讀 Lectures`）。
   - 若為既有講義，確認加工期望（例如：「重整排版＋勘誤補充＋舉一反三練習」vs.「額外轉成特定考試題型」）。
2. **偵測到純英文口語／訪談／影片逐字稿**：
   - 確認使用者這次是要做 **聽力跟讀訓練 (`Shadowing` $\to$ `05_Shadowing_Listening/`)**，還是要做成 **完整閱讀精讀講義 (`Lecture` $\to$ `03_TOEIC/Lectures/` 等)**。
3. **素材同時包含「主題關鍵字」與「文法／寫作指令」**（避免關鍵字劫持，例如「商務書信時態文法」被誤導成 TOEIC Part 7 閱讀題）。

### 2.2 支援使用者快捷指令 (Fast-Track Prefix / Keywords)
若使用者在提示詞中直接包含以下明確指示，則跳過確認閘門直接執行：
- **體裁快捷詞**：
  - `精讀` / `[精讀]` / `Lecture` $\to$ `Lecture` 模式
  - `文法` / `[文法]` / `[文法重構]` / `Grammar` $\to$ `Grammar` 模式
  - `單字` / `辨析` / `[辨析]` / `Vocab` $\to$ `Vocab` 模式
  - `跟讀` / `[跟讀]` / `Shadowing` $\to$ `Shadowing` 模式
  - `錯題` / `[錯題]` / `寫作` / `口說` / `Task 1` / `Task 2` $\to$ `Review & Output` 模式
- **軌道快捷詞**：`多益/TOEIC`、`雅思/IELTS`、`托福/TOEFL`、`通用/General`、`書籍連載/Series`。

---

## 3. 雙維度手冊路由表 (Dual-Dimension Dispatch Matrix)

### 3.1 第一維度：內容體裁手冊（決定筆記架構、歸檔目錄與 `type/` 標籤）

| 體裁 (Archetype) | 載入參考手冊 | 核心產出重心（與豁免項目） | 建議歸檔目錄 | `tags` 必備 `type/` |
| :--- | :--- | :--- | :--- | :--- |
| **🅰️ 文本精讀 (`Lecture`)** | [`references/modes/lecture-mode.md`](./references/modes/lecture-mode.md) | 原文保留 + Readable + 8~10 核心詞 + 長難句 + **完整軌道專屬模組** | `03_TOEIC/Lectures/`<br>`04_IELTS/Academic_Reading/`<br>`08_TOEFL/Lectures/`<br>`09_General_Lectures/`<br>`07_Books/<Book>/` | `type/lecture`<br>*(連載加 `type/series-lecture`)* |
| **🅱️ 文法系統 (`Grammar`)** | [`references/modes/grammar-mode.md`](./references/modes/grammar-mode.md) | 核心直覺決策樹 + 規則結構重整 + **勘誤與迷思破除** + L1 陷阱 + Minimal Pairs + **舉一反三遷移題**。<br>*(豁免原文保留與硬湊 8~10 基礎字)* | `01_Grammar/`<br>*(或 `03_TOEIC/Part5_Grammar_Vocab/`)* | `type/grammar` |
| **🅲 詞彙辨析 (`Vocab`)** | [`references/modes/vocab-nuance-mode.md`](./references/modes/vocab-nuance-mode.md) | **辨析型**：差異光譜表、語意邊界與搭配禁忌 `❌`、語境選詞。<br>**主題型**：情境微段落串聯 + 詞族表。<br>*(豁免原文與閱讀題)* | `02_Vocabulary/Collocations_Nuances/`<br>`02_Vocabulary/Thematic/` | `type/vocabulary` |
| **🅳 跟讀語流 (`Shadowing`)** | [`references/modes/shadowing-mode.md`](./references/modes/shadowing-mode.md) | 乾淨完整原文 + 逐句中英斷句與節奏視覺譜 + 連音/Flap T/弱讀標記 + 口語發音 + 文末軌道詞彙備查與輕量驗收。<br>*(豁免長篇閱讀題與作文)* | `05_Shadowing_Listening/`<br>`04_IELTS/Listening/` | `type/shadowing` |
| **🅴 複盤輸出 (`Review & Output`)** | [`references/modes/review-output-mode.md`](./references/modes/review-output-mode.md) | **錯題**：誤選心理診斷 + 考場反射動作 + **同考點變體舉一反三**。<br>**寫作/口說**：PEEL 論點鏈 + Band 6→8 改寫 + 衍生題遷移 | `03_TOEIC/Mock_Review/`<br>`04_IELTS/Writing_Task1\|2/`<br>`04_IELTS/Speaking/`<br>`08_TOEFL/Academic_Discussion/` | `type/mistake-log`<br>`type/essay`<br>`type/essay-bank` |

### 3.2 第二維度：考試軌道視角（決定考點深度與 `exam`/`level` 規格）

- **優先級 1**：使用者顯式指定（最高準則）。
- **優先級 2**：素材特徵偵測（`TOEIC` 商務職場 / `IELTS` 學術社論與寫作口說 / `TOEFL` 北美科普講座 / `General` 通用通識；**注意：純文法講義不可因例句出現單字就被誤判鎖死**）。
- **對應手冊**：
  - [`references/toeic-track.md`](./references/toeic-track.md)（`exam: TOEIC`, `level: TOEIC-860+`）
  - [`references/ielts-track.md`](./references/ielts-track.md)（`exam: IELTS`, `level: IELTS-Band-7.5+`）
  - [`references/toefl-track.md`](./references/toefl-track.md)（`exam: TOEFL`, `level: TOEFL-100+`）
  - [`references/general-track.md`](./references/general-track.md)（`exam: General`, `level: CEFR-B2-C1`）
  - *(橫向疊加)* [`references/series-mode.md`](./references/series-mode.md)（長篇書籍／連載章節，使用完整路徑 Wikilink）

> **⚠️ 跨體裁軌道適用邊界 (Track Scope Boundary)**：
> 各 `*-track.md` 內定義的「模組五～九」完整流程，**僅在 `Lecture` 體裁下完整產出**。當體裁為 `Grammar`、`Vocab`、`Shadowing` 或 `Review & Output` 時，軌道手冊僅提供**目標考試考點視角、語域標準與高頻陷阱補充**，嚴禁硬塞無關的模組。

---

## 4. 標準 YAML Frontmatter 規範 (Metadata Standards)

所有產出筆記最上方必須包含標準合規 YAML（`tags` 陣列符號強制使用 `-`，嚴禁 `*`）：

```yaml
---
title: "[依體裁與軌道命名，如 文法精析：... / TOEIC 金色證書精讀講義：...]"
aliases: []
source: "[原始資料來源 URL、書名或教材名稱]"
category: Language
subcategory: English
exam: "TOEIC | IELTS | TOEFL | General"
level: "TOEIC-860+ | IELTS-Band-7.5+ | TOEFL-100+ | CEFR-B2-C1"
topic: "[具體主題，如 Verb-Tenses / Business-Organization / AI-Revenue]"
status: learning
created: YYYY-MM-DD
updated: YYYY-MM-DD
review: false
anki-ready: false    # Vocab 卡片類可視情況設為 true
dataview: true
tags:
  - lang/en
  - exam/[toeic | ielts | toefl | general]
  - type/[lecture | grammar | vocabulary | shadowing | mistake-log | essay | essay-bank | series-lecture]
  - topic/[具體主題]
---
```
*(若為 `Series` 書籍連載，依 [`references/series-mode.md`](./references/series-mode.md) 補齊 `series`, `series_type`, `chapter`, `chapter_title`, `moc`, `previous`, `next`，且 Wikilink 一律使用完整 Vault 相對路徑。)*

### 4.1 輸出語法白名單與零 HTML 鐵律 (Syntax Whitelist & No-HTML Policy)

產出的所有 Obsidian 筆記內容，**僅允許使用以下三種語法，嚴禁夾雜任何 HTML 標籤**：

1. **純 Markdown 語法（含 Obsidian 原生擴充）**：
   - **嚴禁 HTML 標籤**：禁止出現 `<br>`、`<details>`、`<summary>`、`<span>`、`<div>`、`<u>`、`<b>`、`<i>`、`<font>`、`<mark>`、`<table>`、`<hr>` 等任何 HTML 語法。
   - **折疊解答與提示**：一律使用 **Obsidian Callout 折疊語法**（例如 `> [!info]- 參考答案與詳解` 或 `> [!tip]- 點擊展開解析`），禁止使用 `<details><summary>`。
   - **表格與換行**：表格儲存格內禁止使用 `<br>`；請改用分號（`；`）、斜線（`/`）、頓號（`、`）連接，或拆分為獨立清單項目。
   - **重點標記**：使用 `**粗體**`、`*斜體*`、`==高亮==`（Obsidian 原生語法），禁止使用 `<mark>` 或 `<span style="...">`。
2. **Mermaid 語法 (` ```mermaid `)**：
   - 適用於文法決策樹、邏輯推演與結構圖；節點文字若有括號等特殊符號須加雙引號，且**圖表標籤內嚴禁使用 `<br>` 等 HTML 標籤**（需換行時請使用 `\n` 或保持精簡單行）。
3. **LaTeX 語法（符合 Obsidian LaTeX Suite 規範）**：
   - 僅在確有必要時（如數學推導、抽象句型公式）才使用 LaTeX；一般箭頭、比較與符號優先使用純文字／Unicode（如 `→`、`↔`、`≠`、`≈`）。
   - 若需要使用 LaTeX，**必須符合 Obsidian LaTeX Suite 用法，統一使用 `$$...$$` 框住**（例如區塊公式以獨立成行的 `$$` 包覆，或依 LaTeX Suite 規範以 `$$...$$` 標記），**嚴禁使用單 `$...$` 或 `\(...\)` / `\[...\]`**，避免與金額符號 `$` 或外掛觸發範圍衝突。

---

## 5. 二階段自我審核機制 (Archetype-Aware Two-Pass QA)

在輸出最末端，必須依**本次選定的體裁**進行 Pass 2 自檢，並附上品質複審摘要表格（**不再用單一文章精讀標準去誤審文法或跟讀筆記**）：

```markdown
---

### 講義品質複審摘要 (Quality Assurance Summary)
| 檢核項目 | 標準要求 | 審查結果 | 備註說明 |
| :--- | :--- | :---: | :--- |
| **體裁與軌道精準度** | 正確匹配學習需求體裁與考試視角（未硬套無關模組） | [Pass] | [例如：體裁為 Grammar (01_Grammar)，軌道視角為 TOEIC] |
| **手冊雙維度加載** | 正確讀取指定 `modes/*.md` 與 `*-track.md` | [Pass] | 已加載 grammar-mode.md + toeic-track.md |
| **YAML 與歸檔合規度** | `type/` 標籤與體裁一致，`-` 陣列符號合規 | [Pass] | `type/grammar`，建議歸檔於 `01_Grammar/` |
| **既有講義重構增值** | *(重構模式)* 保留核心知識並完成勘誤補正、閱讀動線優化與知識擴充 | [Pass / N/A] | [例如：已修正原稿過度簡化之處並補上 3 項例外邊界] |
| **體裁核心品質驗收** | 依體裁檢核：精讀(8~10詞+唯一解考題) / 文法(對比+舉一反三) / 辨析(邊界+禁忌) / 跟讀(IPA+節奏譜) / 複盤(變體遷移) | [Pass] | [具體說明驗收通過項目] |
| **純淨語法與 Obsidian 相容性** | 零 HTML 標籤（無 `<br>`/`<details>`）；折疊用 Callout；Mermaid 無 HTML；LaTeX 僅必要時使用並以 `$$...$$` 框住 | [Pass] | 符合純 Markdown / Mermaid / Obsidian LaTeX Suite 規範 |
| **Series 導航合規度** | *(僅系列模式)* `series`/`chapter` 齊全且導航使用完整路徑 | [Pass / N/A] | — |
```

---

## 6. 版本歷史與變更記錄 (Changelog & Diff History)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `3.2.0` | 2026-12-02 | **優化 `Shadowing` 體裁手冊 (`shadowing-mode.md`)** | 先提供乾淨完整原文（含可選折疊譯文）供盲聽對照再進入逐句講解，並於文末新增「軌道詞彙備查與延伸學習附錄」（含 TOEIC/IELTS/TOEFL/General 進階單字表與輕量語境小測驗） |
| `3.1.0` | 2026-12-01 | **新增「輸出語法白名單與零 HTML 鐵律」** | 禁止輸出夾雜 `<br>`、`<details>` 等 HTML 語法；限定僅使用純 Markdown（含 Obsidian Callout 折疊）、Mermaid 與符合 Obsidian LaTeX Suite 規範（`$$...$$`）之 LaTeX 語法，並於 QA 摘要與參考手冊同步清潔 |
| `3.0.0` | 2026-11-30 | **重構為雙維度架構 (`Archetype x Track`) + 人為分流確認閘門** | 解決既有文法／辨析／跟讀講義被強迫套入文章精讀模板而「四不像」的問題。新增 `references/modes/` 五大體裁手冊、釐清軌道手冊跨體裁邊界、為既有講義重構導入「勘誤補正、知識增量、舉一反三遷移訓練」，並使文末 QA 隨體裁動態適配 |
| `2.3.0` | 2026-11-27 | 新增長篇書籍與系列連載疊加模式 (`references/series-mode.md`) | 支援逐章輸入書籍內容，提供完整路徑 Wikilink 導航、模組零前情提要、跨章詞彙復現標記與 Book MOC 範本 |
| `2.2.0` | 2026-11-27 | 導入雙模輸入識別與內容繼承鐵律 | 新增「生語料提煉模式」與「既有講義重構升級模式」分流 |
| `2.1.0` | 2026-11-15 | 支援四軌分流與漸進式按需加載架構 | 整合 TOEIC、IELTS、TOEFL 與 General 四大軌道 |
| `2.0.0` | 2026-11-15 | 初版建立 | 整合各獨立英語考試講義生成邏輯 |
