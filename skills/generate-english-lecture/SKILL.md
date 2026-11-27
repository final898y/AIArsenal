---
name: "generate-english-lecture"
id: "generate-english-lecture"
title: "全方位英語精讀與檢定講義生成引擎 (Universal Multi-Track English Engine)"
version: "2.3.0"
type: "skill"
category: "language"
tags:
  - english-engine
  - multi-track
  - toeic
  - ielts
  - toefl
  - general-english
  - progressive-disclosure
  - quality-assurance
  - handout-refactoring
  - content-inheritance
  - series-mode
target_platform: "general"
target_models:
  - "gemini-2.5-pro"
  - "gemini-2.0-flash"
  - "claude-3.5-sonnet"
author: "ai-arsenal"
created_at: "2026-11-15"
updated_at: "2026-11-27"
summary: "全能型英語精讀講義生成引擎。具備雙模輸入識別（生語料提煉 vs. 既有講義重構升級）、智慧模式路由（TOEIC/IELTS/TOEFL/General 四軌）、長篇書籍連載疊加模式 (Series Mode) 與漸進式按需加載 (Progressive Disclosure) 架構，嚴格遵循內容繼承鐵律，產出標準 YAML 元數據並內建二階段自我稽核機制。"
description: "Universal English study material engine with dual-mode input handling (raw extraction vs. handout refactoring), 4-track routing (TOEIC, IELTS, TOEFL, General), optional Series/Book overlay mode (full-path Wikilink navigation, continuity bridge, Book MOC), and progressive disclosure architecture with Two-Pass QA."
---

# Universal Multi-Track English Engine (全方位英語精讀與檢定講義生成引擎)

> **核心定位**
> 本 Skill 為知識庫的主力講義生成引擎。專門解決「日常素材混著讀」以及「既有講義現代化重構」的雙重需求：
> 1. **生語料提煉 (Raw Material Extraction)**：將任何未經加工的英文文本（新聞、Podcast/影片逐字稿、學術論文、考試真題）提煉為高學習密度的專業講義。
> 2. **既有講義升級重構 (Existing Handout Refactoring)**：輸入已具備單字、文法或註釋的現成講義時，**強制啟動內容繼承鐵律**，嚴禁丟棄原有單字或自己重寫，而是針對既有內容進行規格深化並補齊缺漏模組。
> 採用**漸進式按需加載架構 (Progressive Disclosure)**：主入口負責判定素材型態、專精軌道與通用基礎標準，接著**按需讀取專屬手冊**，避免單次載入過多上下文，同時維持多益、雅思、托福與通用領域最頂級的教學專精深度。

---

## 1. 執行流程與漸進式載入檢核表 (Workflow & Progressive Loading)

處理輸入素材時，請依序執行以下 6 個標準化步驟：

```markdown
- [ ] 步驟 0【素材型態偵測】：判定輸入是「🅰️ 生語料提煉模式」還是「🅱️ 既有講義重構升級模式」。
- [ ] 步驟 1【軌道路由判定】：依據「優先級 1 使用者指令 > 優先級 2 關鍵字特徵 > 優先級 3 通用預設」，確定本次講義之軌道 (TOEIC / IELTS / TOEFL / General)。
- [ ] 步驟 2【按需載入專屬手冊】：使用 read_file 工具動態讀取對應的專精指南（嚴禁一次讀取所有非相關手冊）：
      - TOEIC 模式   --> 讀取 .agents/skills/generate-english-lecture/references/toeic-track.md
      - IELTS 模式   --> 讀取 .agents/skills/generate-english-lecture/references/ielts-track.md
      - TOEFL 模式   --> 讀取 .agents/skills/generate-english-lecture/references/toefl-track.md
      - General 模式 --> 讀取 .agents/skills/generate-english-lecture/references/general-track.md
      - 📚 Series 疊加 --> 若輸入為書籍章節/系列連載，額外讀取 references/series-mode.md
- [ ] 步驟 3【構建公共基礎層（執行型態專屬規範）】：
      - 🅰️ 生語料模式：自主提取 100% 原始語料、可讀精煉版、精選 8~10 個核心詞彙與語法長難句。
      - 🅱️ 既有講義模式：【強制繼承】原講義核心單字清單（進行規格深化補全，不重挑）與既有文法解析，並重構為標準 YAML 表頭與規範版面。
- [ ] 步驟 4【構建分流專精層】：依據加載之專精手冊，嚴格產出該軌道專屬模組（如多益連讀與跟讀視覺譜、雅思改寫與PEEL、托福速記與學術討論寫作）。若為既有講義，則無縫補齊其欠缺的高階專精模組。
- [ ] 步驟 5【二階段自我檢核】：執行 Pass 2 審查（出題唯一正解、標籤合規、音標正確、既有內容繼承度），並於講義文末附上 QA 審查表格。
```

---

## 2. 雙模輸入識別與智慧路由矩陣 (Dual-Mode Input & Routing Matrix)

```mermaid
flowchart TD
    Start[輸入素材與提示詞] --> DetectType{步驟 0: 素材型態特徵判定}
    
    DetectType -- 純文章 / 逐字稿 / 論文 / 考試生語料 --> ModeA[🅰️ 生語料提煉模式 Raw Extraction]
    DetectType -- 內含單字清單 / 中文註釋 / 文法解說 / 現成講義 --> ModeB[🅱️ 既有講義升級模式 Handout Refactoring]
    
    ModeA --> RouteTrack{步驟 1: 專精軌道路由判定}
    ModeB --> RouteTrack
    
    RouteTrack -- 使用者指定或商務特徵 --> TrackTOEIC[TOEIC 模式: 讀取 references/toeic-track.md]
    RouteTrack -- 使用者指定或社會社論 --> TrackIELTS[IELTS 模式: 讀取 references/ielts-track.md]
    RouteTrack -- 使用者指定或科普講座 --> TrackTOEFL[TOEFL 模式: 讀取 references/toefl-track.md]
    RouteTrack -- 通用日常通識 --> TrackGeneral[General 模式: 讀取 references/general-track.md]
    
    TrackTOEIC --> BuildBase[步驟 3: 構建公共基礎層]
    TrackIELTS --> BuildBase
    TrackTOEFL --> BuildBase
    TrackGeneral --> BuildBase
    
    BuildBase --> BuildSpec[步驟 4: 依手冊補齊分流專精層]
    BuildSpec --> TwoPassQA[步驟 5: 二階段 QA 檢核輸出]
```

### 1. 輸入素材型態判定規則 (Input Type Detection)

| 輸入型態 | 識別特徵 (Keywords / Structural Cues) | 處理方針 |
| :--- | :--- | :--- |
| **🅰️ 生語料模式 (Raw Material)** | 純英文文本、YouTube/Podcast 完整逐字稿、未附解說之新聞報導、純學術論文段落。 | **全自動提煉**：Agent 完整扮演解構者，自主挑選核心詞、撰寫文法剖析並設計題目。 |
| **🅱️ 既有講義升級模式 (Handout Refactoring)** | 文本中已出現：`單字`、`Vocabulary`、`詞彙`、`片語`、`IPA/音標`、`文法解析`、`考點`、`例句中譯`、`Part 5/7`、舊版 Markdown/YAML 表頭。 | **繼承優先與規格補全**：**嚴禁丟棄原講義單字另起爐灶**！必須尊重原作者的教學選詞，予以保留並按規範升級補全。 |

### 2. 既有講義升級模式的四大鐵律 (Inheritance & Refactoring Mandates)

當判定為 **🅱️ 既有講義升級模式** 時，Agent 必須強制遵守以下四大原則：

1. **核心詞彙 100% 繼承與規格深化 (Vocabulary Fidelity & Enrichment)**：
   - **原講義單字清單為最高優先級**：直接採用原講義已列出的所有單字作為「模組三」的基底，**絕對不得任意替換成其他單字**。
   - **深化補全標準欄位**：若原講義僅有單字與簡略中文釋義，Agent 負責將每個單字深化補齊為：`IPA 國際音標` + `詞性` + `英英精準釋義` + `2 組強搭配詞 (Collocations)` + `2 個繁中情境例句`。
   - **數量調節**：若原講義單字少於 8 個，才由 Agent 從文本中精選高價值詞彙補足至 8~10 個；若原講義已有 8 個以上，則全數保留並深化。
2. **既有文法長難句保留與結構化拆解 (Grammar Preservation & Depth)**：
   - 提取原講義中所提及的核心句型、時態與語法解說，整併入「模組四」。
   - 在保留原解說的基礎上，依據進階句構規範（主幹、從屬子句、修飾語拆解）進行排版與結構升級。
3. **專精層無縫補齊 (Specialized Gap Filling)**：
   - 檢視原講義缺乏哪些專精模組，並依照加載之軌道手冊（`toeic-track.md` 等）無縫補足：
     - 若缺少連讀與語流標記，補足 `Connected Speech` 與**跟讀視覺譜 (Shadowing Notation)**。
     - 若缺少模擬題，補足 **Part 5/7 題型與干擾項破綻分析**。
4. **標準化元數據對齊 (YAML Frontmatter Alignment)**：
   - 將原講義中散落的標題、來源、日期整合為標準 Dataview YAML 表頭。

---

### 3. 智慧軌道路由判定規則 (Track Routing Rules)

1. **優先級 1：使用者顯式指令 (User Explicit Override)**
   - 使用者在提示中提及「多益/TOEIC」、「雅思/IELTS」、「托福/TOEFL」或「通用/General」（例如：`請用托福模式精讀這篇` 或輸入帶有 `#toeic` 標籤），**一律以使用者指示為最高準則**。

2. **優先級 2：自動特徵識別 (Content & Keyword Auto-Detection)**
   - **🅰️ TOEIC 商務職場模式**：
     - *特徵關鍵字*：`CEO`, `revenue`, `quarterly report`, `supply chain`, `merger`, `acquisition`, `human resources`, `logistics`, `contract`, `itinerary`, `press release`, `conference`, `discount`, `client`, `customer service`, `podcast interview`。
     - *素材屬性*：商業財經新聞（Yahoo Finance, Bloomberg, WSJ）、職場通告、商務訪談錄音逐字稿。
   - **🅱️ IELTS 雅思學術模式**：
     - *特徵關鍵字*：`global warming`, `biodiversity`, `urbanization`, `cultural heritage`, `government spending`, `education system`, `social inequality`, `discuss both views`, `agree or disagree`, `Task 1`, `Task 2`, `The Guardian`, `BBC News`, `The Economist`。
     - *素材屬性*：英聯邦社論、人文社會與環境議題長文、雅思作文真題。
   - **🅲 TOEFL 托福學術模式**：
     - *特徵關鍵字*：`astronomy`, `geology`, `paleontology`, `evolutionary biology`, `archaeology`, `dormitory`, `campus facility`, `professor's lecture`, `Scientific American`, `National Geographic`, `Academic Discussion`, `integrated task`。
     - *素材屬性*：北美大學課堂演講逐字稿、自然科學科普文章、校園生活情境對話。

3. **優先級 3：預設通用精讀模式 (General Track)**
   - 當素材為廣泛的生活散文、科技通識、人物故事或無法明確歸類時，自動套用通用精讀模式。

---

## 3. 公共基礎層規範 (Core Foundation)

所有講義均需包含以下前置架構：

### 1. 標準 YAML Frontmatter 表頭
```yaml
---
title: "[模式識別] 精讀講義：[繁體中文精煉標題]"
aliases: []
source: "[原始資料來源名稱或 URL]"
category: Language
subcategory: English
exam: "TOEIC | IELTS | TOEFL | General"
level: "TOEIC-860+ | IELTS-Band-7.5+ | TOEFL-100+ | CEFR-B2-C1"
topic: "[主題範疇，如 Business / Environment / Technology / Astronomy]"
status: learning
created: YYYY-MM-DD
updated: YYYY-MM-DD
review: false
anki-ready: false
dataview: true
tags:
  - lang/en
  - exam/[toeic | ielts | toefl | general]
  - type/lecture
  - topic/[具體主題]
  - [選填專項標籤，依加載手冊指示]
---
```

### 2. 基礎模組一至四 (雙模處置指引)

- **模組一：原文保留 (Verbatim Source Material)**：
  - 100% 完整保留原始英文語料（若為既有講義，則提取其核心文章/文本段落）。
- **模組二：可讀精煉版本 (Polished Readable Version)**：
  - 進行意群切分、斷句優化、消除原語料口誤，附修訂註記。
- **模組三：核心詞彙與強搭配詞 (Core Vocabulary & Collocations)**：
  - *生語料模式*：精選 8~10 個具備高學習價值的核心詞。
  - *既有講義模式*：**強制優先繼承原講義單字清單**，將每個原單字擴充補齊為標準 5 大欄位（IPA 音標、詞性、英英精準釋義、2 組強搭配詞、2 個繁中語境例句）。
- **模組四：高級長難句與語法多樣性剖析 (Grammatical Range & Syntax)**：
  - *生語料模式*：自主拆解 2~3 個進階長難句的主幹與修飾成分。
  - *既有講義模式*：**繼承原講義之語法考點與難句解析**，升級為結構化句構拆解並提供句型改造示範。

---

## 4. 分流專精層加載指引 (Specialized Reference Dispatch)

完成公共基礎層後，Agent 必須根據加載的專精手冊內容產出後續模組（既有講義模式則用於補齊其原先欠缺之模組）：

| 模式 (Track) | 對應專精參考手冊 | 專屬核心模組內容 |
| :--- | :--- | :--- |
| **🅰️ TOEIC** | [`references/toeic-track.md`](./references/toeic-track.md) | 職場語塊、連讀語流標記 (Linking/Flap T/Weak Forms)、**跟讀視覺譜**、**Part 5/6/7 題型 + 干擾項破綻分析** |
| **🅱️ IELTS** | [`references/ielts-track.md`](./references/ielts-track.md) | **同義改寫矩陣 (4欄)**、GRA 語法升級對比 (Band 6 vs 8)、**Writing Task 2 PEEL 論點鏈**、Speaking Part 2/3、閱讀題 |
| **🅲 TOEFL** | [`references/toefl-track.md`](./references/toefl-track.md) | **學術講座路標詞與雙欄速記筆記**、**句子插入題 [A][B][C][D]**、**文章總結題 (6選3)**、**新制學術討論寫作範例** |
| **🅳 General** | [`references/general-track.md`](./references/general-track.md) | **語境正式度切換矩陣** (Informal vs. Semi-formal vs. Formal)、**自然語調節奏跟讀指引**、雙向實戰應用場景 |
| **📚 Series 疊加** | [`references/series-mode.md`](./references/series-mode.md) | **完整路徑章節導航條**、**模組零：前情提要與術語追蹤**、跨章詞彙復現標記、**Book MOC 儀表板範本** |

---

## 5. 二階段自我審核機制 (Two-Pass Self-Correction)

在講義輸出最末端，必須包含 QA 品質複審摘要表格（在既有講義模式下，特別檢核單字繼承之忠實度）：

```markdown
---

### 講義品質複審摘要 (Quality Assurance Summary)
| 檢核項目 | 標準要求 | 審查結果 | 備註說明 |
| :--- | :--- | :--- | :--- |
| **素材型態與繼承度** | 正確辨識生語料或講義；既有講義單字與解析 100% 繼承 | [Pass] | [例如：已辨識為既有講義，原列 6 個單字全數保留並深化補齊] |
| **模式路由精確度** | 準確匹配素材特徵或遵從使用者指示 | [Pass] | [例如：偵測到科技科普詞彙，啟用 TOEFL 模式] |
| **專精手冊加載** | 正確讀取指定 track 參考手冊 | [Pass] | 已加載 references/[track]-track.md |
| **YAML 表頭完整度** | 欄位符合 Dataview 規範，標籤正確 | [Pass] | exam, level, tags 設定合規 |
| **考題唯一正解驗證** | 題目正解唯一，干擾選項合理誘答 | [Pass] | 題型設計嚴謹，干擾項破綻解析完整 |
| **專精模組落實度** | 完整產出或無縫補齊對應模式之專屬模組 | [Pass] | [例如：已補齊跟讀視覺譜與 Part 5 題目] |
| **Series 導航合規度** | *(僅系列模式)* `series`/`chapter` 齊全且導航使用完整路徑 | [Pass / N/A] | [例如：已使用 `[[07_Books/...]]` 完整路徑並附前情提要] |
```

---

## 6. 版本歷史與變更記錄 (Changelog & Diff History)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `2.3.0` | 2026-11-27 | 新增長篇書籍與系列連載疊加模式 (`references/series-mode.md`) | 支援逐章輸入書籍內容，提供完整路徑 Wikilink 導航、模組零前情提要、跨章詞彙復現標記與 Book MOC 範本 |
| `2.2.0` | 2026-11-27 | 導入雙模輸入識別與內容繼承鐵律 | 新增「生語料提煉模式」與「既有講義重構升級模式」分流；強制規定既有講義之單字與文法解析 100% 繼承深化，禁止丟棄原有單字另行自選，並在文末 QA 加入繼承度審核 |
| `2.1.0` | 2026-11-15 | 支援四軌分流與漸進式按需加載架構 | 整合 TOEIC、IELTS、TOEFL 與 General 四大軌道，透過 references/ 按需載入參考指南 |
| `2.0.0` | 2026-11-15 | 初版建立 (旗艦英語講義生成引擎) | 整合各獨立英語考試講義生成邏輯 |
