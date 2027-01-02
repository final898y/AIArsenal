# 🧰 AI Arsenal & Knowledge Vault

> 個人專屬的 AI 智慧中樞與自動化工具庫：收錄 **精選 Prompts**、**Agent Skills**、**Gemini Web Skills**、**Google Apps Script (GAS)** 自動化腳本、**瀏覽器擴充套件 (Chrome Extensions)**、**Meta Muse 實作空間規格** 與 **Obsidian 外掛 (Obsidian Plugins)**。

[![Version](https://img.shields.io/badge/version-1.2.0-blue.svg)](AGENTS.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](#)
[![Maintenance](https://img.shields.io/badge/maintained%3F-yes-brightgreen.svg)](#)

---

## 🧭 目錄導覽 (Table of Contents)

- [倉庫簡介](#-倉庫簡介)
- [資料夾結構](#-資料夾結構)
- [資源索引目錄](#-資源索引目錄)
  - [1. 提示詞庫 (Prompts)](#1-提示詞庫-prompts)
  - [2. Agent 技能組 (Skills)](#2-agent-技能組-skills)
  - [3. Google Apps Script 自動化 (GAS)](#3-google-apps-script-自動化-gas)
  - [4. 瀏覽器擴充套件 (Browser Extensions)](#4-瀏覽器擴充套件-browser-extensions)
  - [5. Meta Muse 實作空間規格 (Meta Muse Spaces)](#5-meta-muse-實作空間規格-meta-muse-spaces)
  - [6. Obsidian 外掛 (Obsidian Plugins)](#6-obsidian-外掛-obsidian-plugins)
- [版本管理與比對機制](#-版本管理與比對機制)
- [規格與維護規範 (AGENTS.md)](#-規格與維護規範)
- [授權與聲明](#-授權與聲明)

---

## 📖 倉庫簡介

本倉庫旨在將日常開發、語言學習、內容重構與自動化流程中累積的高價值資產進行系統化管理：

1. **Prompts**：經過反覆調優的高效通用提示詞範本。
2. **Skills**：適用於 AI Agent（如 Antigravity / Claude Code）的自定義執行技能。
3. **Google Apps Script**：串接 LINE、Google Workspace 等雲端自動化程式碼。
4. **Browser Extensions**：適用於 Google Chrome (Manifest V3) 的自製輕量擴充套件。
5. **Meta Muse Spaces**：利用 Meta Muse 內建唯讀工具串聯 Instagram 與 Threads 的個人空間實作規格文件。
6. **Obsidian Plugins**：專為 Obsidian 閱讀與筆記工作流開發的自製外掛專案。

---

## 📁 資料夾結構

```text
.
├── browser-extensions/              # 瀏覽器擴充套件 (Chrome MV3)
│   ├── cambridge-dictionary-lookup/ # 劍橋雙解詞典快速查詢套件
│   ├── anti-logout-assistant/       # 防登出雙模式助手 (e等公務園 / 一般網頁)
│   ├── hccg-scraper-ext/            # 新竹市府新聞擷取器 (支援五大分類與增量匯出)
│   ├── edms-doc-downloader/         # 公文命名與批次下載助手 (自動建資料夾與保留副檔名)
│   └── README.md                    # 擴充套件庫總覽說明
├── meta-muse/                       # Meta Muse 實作空間規格 (IG / Threads 串聯)
│   ├── ig-threads-organizer-complete-design-spec.md # 雙空間統一完整設計說明書 (IG v2.7 / Threads v3.5)
│   ├── ig-liked-space-design.md     # IG 按愛心／珍藏整理空間規格 (v2.7，含 v2.1 基線)
│   ├── threads-liked-space-spec.md  # Threads 按愛心整理空間規格 (v3.5，含 v3.1 基線)
│   ├── db-schema-crosscheck.md      # 雙空間 SQLite Schema 與規格對帳報告 (v2.1 / v3.1 基線，D1–D11)
│   ├── ig-schema.sql                # IG 空間正式庫唯讀匯出 SQLite DDL 與十大分類種子 (v2.7)
│   ├── threads-schema.sql           # Threads 空間正式庫唯讀匯出 SQLite DDL 與八大分類種子 (v3.5)
│   └── README.md                    # Meta Muse 空間規格總覽與索引
├── obsidian-plugins/                # Obsidian 外掛專案
│   ├── obsidian-dictionary-lookup/  # 反白字典查詢外掛 (Free / MW / 桌機 Cambridge iframe)
│   └── README.md                    # Obsidian 外掛總覽與索引
├── prompts/                         # 精選通用提示詞庫 (統一收錄)
│   ├── python-ml-tutor.md           # Python & ML 零基礎學習導師
│   ├── shadowing-coach.md           # Shadowing（跟讀）教練
│   ├── toeic-golden-lecture.md      # TOEIC 金色證書講義生成
│   ├── markdown-course-converter.md # AI 課程轉 Markdown 筆記
│   ├── markdown-course-auditor.md   # 課程講義審核校對與修訂
│   ├── exam-question-to-handout.md  # 考古題轉自足式精讀講義
│   ├── markdown-knowledge-handout-generator.md # Markdown 知識講義自動生成
│   └── archive/                     # 歷史重大版本快照 (提供離線對照)
├── gemini-skills/                   # Google Gemini 網頁版專用純淨 Skills (零聯網腳本，可直接上傳)
│   ├── draft-hccg-press-release/    # 新竹市政府新聞稿撰寫技能 (Gemini 網頁版)
│   └── README.md                    # Gemini 網頁版上傳指南與索引
├── skills/                          # AI Agent 技能 (含 SKILL.md 與輔助工具)
│   ├── convert-course-to-markdown/  # AI 課程轉 Markdown 筆記 Skill
│   ├── convert-vocabulary-to-obsidian/ # 英文教材單字轉 Obsidian 結構化筆記 Skill
│   ├── audit-course-markdown/       # 課程講義審核校對與修訂 Skill
│   ├── audit-english-lecture/       # 英文學習筆記獨立複審與品管校正 Skill (支援多體裁與盲測)
│   ├── draft-government-memo/       # 公文簽呈與便簽生成 Skill (含 examples/ 範例庫)
│   ├── draft-hccg-press-release/    # 新竹市政府新聞稿撰寫與雙軌語料同步 Skill
│   ├── generate-english-lecture/    # 全方位英語學習筆記與講義生成引擎 (五大體裁 × 四大軌道)
│   ├── organize-english-vault/      # Obsidian 英文知識庫架構整理與 Frontmatter 稽核 Skill
│   └── archive/                     # 歷史技能快照封存 (單一 .md，避免 Agent 誤觸)
├── scripts/                         # 程式碼與自動化工具
│   └── gas/                         # Google Apps Script 專案
│       ├── line-bots/               # LINE 訊息整合與自動化服務
│       └── utilities/               # 資料表、雲端硬碟等批次工具
├── AGENTS.md                        # Agent 遵循準則、Metadata 規範與維護標準
└── README.md                        # 倉庫主說明文件與快速索引
```

---

## 📑 資源索引目錄

### 1. 提示詞庫 (Prompts)

| ID                          | 名稱                       | 類別        | 目標平台 / 模型        | 最新版本 | 檔案路徑                                                                       | 說明                                                                            |
| :-------------------------- | :------------------------- | :---------- | :--------------------- | :------- | :----------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `python-ml-tutor`           | Python & ML 零基礎學習導師 | 教育 / 程式 | Gemini / 2.0 Flash     | `v1.0.0` | [`prompts/python-ml-tutor.md`](prompts/python-ml-tutor.md)                     | 為零基礎自學者拆解 ML 程式碼與語法原理                                          |
| `shadowing-coach`           | Shadowing（跟讀）教練      | 語言學習    | Gemini / 2.0 Flash     | `v1.1.0` | [`prompts/shadowing-coach.md`](prompts/shadowing-coach.md)                     | 英文跟讀口說訓練、多益10+核心與主題延伸單字、文法深度舉一反三與發音糾錯         |
| `toeic-golden-lecture`      | TOEIC 金色證書講義生成     | 語言學習    | General / Pro          | `v2.7.0` | [`prompts/toeic-golden-lecture.md`](prompts/toeic-golden-lecture.md)           | 依據真實語料生成自帶 YAML 表頭之高擬真金色證書講義、詞彙語塊與連讀跟讀強化       |
| `markdown-course-converter` | AI 課程轉 Markdown 筆記    | 內容轉化    | General / 1.5 Pro      | `v1.2.4` | [`prompts/markdown-course-converter.md`](prompts/markdown-course-converter.md) | 將線上課程文字重組為高結構化、自帶 YAML Metadata 與延伸概念解析的 Markdown 筆記 |
| `markdown-course-auditor`   | 課程講義審核校對與修訂     | 內容審核    | General / 2.0 Flash    | `v1.1.0` | [`prompts/markdown-course-auditor.md`](prompts/markdown-course-auditor.md)     | 深度稽核講義疏漏、技術錯誤與術語規範並產出訂正改寫版                            |
| `exam-question-to-handout`  | 考古題轉自足式精讀講義     | 考試 / 教育 | General / Flash & Pro  | `v1.0.0` | [`prompts/exam-question-to-handout.md`](prompts/exam-question-to-handout.md)   | 將題目與選項展開為免查課本之高密度 Markdown 自足式精讀講義                      |
| `markdown-knowledge-handout-generator` | Markdown 知識講義自動生成 | 教育 / 自學 | General / Flash & Pro | `v1.0.0` | [`prompts/markdown-knowledge-handout-generator.md`](prompts/markdown-knowledge-handout-generator.md) | 將日常問題或文章摘錄自動轉化為結構化自足式知識精讀講義 |

---

### 2. Agent 技能組 (Skills)

> 目前收錄適用於各類 Agentic AI 架構的 Skills。

| Skill ID                    | 技能名稱                              | 適用平台                       | 版本     | 檔案路徑                                                                                   | 說明                                                                            |
| :-------------------------- | :------------------------------------ | :----------------------------- | :------- | :----------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `convert-course-to-markdown` | AI 課程章節轉 Markdown 學習筆記       | General / Gemini / Antigravity | `v1.0.0` | [`skills/convert-course-to-markdown/SKILL.md`](skills/convert-course-to-markdown/SKILL.md) | 將線上課程文字重組為高結構化、自帶標準 YAML Metadata 與自測題詳解的 Markdown 筆記 |
| `convert-vocabulary-to-obsidian` | 英文教材單字轉 Obsidian 結構化筆記 | General / Gemini / Antigravity | `v1.2.0` | [`skills/convert-vocabulary-to-obsidian/SKILL.md`](skills/convert-vocabulary-to-obsidian/SKILL.md) | 依例句情境分組、目標詞粗體高亮，全面改採雙向鏈結與層級標籤，內建考試講義品質檢核與零表情符號格式 |
| `audit-course-markdown`      | Markdown 課程講義審核、校對與修訂改寫 | General / Gemini / Antigravity | `v1.0.0` | [`skills/audit-course-markdown/SKILL.md`](skills/audit-course-markdown/SKILL.md)         | 深度稽核講義疏漏、技術錯誤、YAML 規範並產出訂正改寫版                            |
| `draft-government-memo`     | 公文簽呈與便簽生成                    | General / Gemini / Antigravity | `v1.0.0` | [`skills/draft-government-memo/SKILL.md`](skills/draft-government-memo/SKILL.md)         | 依來函自動生成簽或便簽草稿，支援派員參訓表單與模組化範例庫 (examples/)           |
| `draft-hccg-press-release`  | 新竹市政府新聞稿撰寫與語料同步        | General / Gemini / Antigravity | `v1.0.0` | [`skills/draft-hccg-press-release/SKILL.md`](skills/draft-hccg-press-release/SKILL.md)   | 依據竹市府五大新聞體例撰寫新聞稿，內建首長語錄人工覆寫層與 `sync_corpus.py` 增量更新機制 |
| `generate-english-lecture`  | 全方位英語學習筆記與講義生成引擎      | General / Gemini / Antigravity | `v3.2.0` | [`skills/generate-english-lecture/SKILL.md`](skills/generate-english-lecture/SKILL.md)     | 雙維度漸進式加載引擎（五大體裁 × 四大考試軌道 + Series 連載疊加），內建人為分流確認閘門、既有講義勘誤、舉一反三遷移與純 Markdown/Mermaid/LaTeX Suite (`$$`) 零 HTML 輸出規範 |
| `audit-english-lecture`     | 英文學習筆記獨立複審與品管校正        | General / Gemini / Antigravity | `v2.1.1` | [`skills/audit-english-lecture/SKILL.md`](skills/audit-english-lecture/SKILL.md)           | 對齊 `generate-english-lecture v3.2.0`，依體裁動態切換稽核標準，透過獨立上下文執行考題盲測、文法事實勘誤、IPA 連音校驗、搭配詞審查、YAML 稽核與零 HTML 語法淨化 |
| `organize-english-vault`    | Obsidian 英文知識庫架構整理與 Frontmatter 稽核 | General / Gemini / Antigravity | `v1.2.0` | [`skills/organize-english-vault/SKILL.md`](skills/organize-english-vault/SKILL.md)       | 對齊五大體裁與四軌 + Series 連載規格，支援 TOEIC/IELTS/TOEFL/General 標準歸檔、YAML 稽核、搬家後完整路徑 Wikilink 修復與 Dataview 維護 |

#### Google Gemini 網頁版純淨技能包 (`gemini-skills/`)
> 專為 Google Gemini 網頁版「技能 (Skills)」上傳規範（禁止聯網指令碼、無 `.pyc` 隱藏二進位檔）獨立隔離，總覽請見 [`gemini-skills/README.md`](gemini-skills/README.md)：
- [`gemini-skills/draft-hccg-press-release/`](gemini-skills/draft-hccg-press-release/SKILL.md)（新竹市政府新聞稿撰寫技能・無腳本版，由 `sync_corpus.py` 自動同步最新 `references/*.md`）

#### 歷史技能版本快照 (Archived Skills)
> 為避免 Agent 進行技能掃描時產生重複或路由衝突，已全面整併的舊版獨立技能已封存為靜態 Markdown 快照：
- [`skills/archive/generate-toeic-lecture-v1.2.0.md`](skills/archive/generate-toeic-lecture-v1.2.0.md)（已整併至 `generate-english-lecture` 的 TOEIC 軌道）
- [`skills/archive/generate-ielts-material-v1.0.0.md`](skills/archive/generate-ielts-material-v1.0.0.md)（已整併至 `generate-english-lecture` 的 IELTS 軌道）

---

### 3. Google Apps Script 自動化 (GAS)

| 腳本名稱                        | 類別                     | 觸發模式              | 關聯服務                                         | 檔案路徑                                                                                                     |
| :------------------------------ | :----------------------- | :-------------------- | :----------------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| `line-auto-center.js`           | 訊息推播 / 信用卡 / 股票 | Webhook / Time-driven | LINE Messaging API, Sheets, Fugle, Yahoo Finance | [`scripts/gas/line-bots/line-auto-center.js`](scripts/gas/line-bots/line-auto-center.js)                     |
| `line-civil-service-account.js` | 業務服務 / 路燈檢索      | Webhook / Trigger     | LINE Messaging API, Google Sheets                | [`scripts/gas/line-bots/line-civil-service-account.js`](scripts/gas/line-bots/line-civil-service-account.js) |

---

### 4. 瀏覽器擴充套件 (Browser Extensions)

| 套件 ID | 套件名稱 | 類別 | 架構 / 模式 | 最新版本 | 檔案路徑 | 說明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `cambridge-dictionary-lookup` | 劍橋雙解詞典快速查詢 | 語言學習 / 閱讀輔助 | Chrome MV3 (Context Menu) | `v1.0.0` | [`browser-extensions/cambridge-dictionary-lookup/`](browser-extensions/cambridge-dictionary-lookup/README.md) | 選取網頁文字後透過右鍵選單，快速直達劍橋官方繁體中文雙解詞典查詢釋義與例句。 |
| `anti-logout-assistant` | 防登出雙模式助手 | 工作生產力 / 連線維持 | Chrome MV3 (Alarms + Observer) | `v2.3.0` | [`browser-extensions/anti-logout-assistant/`](browser-extensions/anti-logout-assistant/README.md) | 支援 e等公務園雙軌維持（MutationObserver 0秒即時攔截彈窗、Session 探測）與一般網頁定時重整之雙模式工具。 |
| `hccg-scraper-ext` | 新竹市府新聞擷取器 | 市政語料蒐集 / 爬蟲 | Chrome MV3 (ActiveTab + Scripting) | `v1.1.0` | [`browser-extensions/hccg-scraper-ext/`](browser-extensions/hccg-scraper-ext/README.md) | 擷取新竹市政府官網列表與新聞內文，自動辨識五大分類並支援限量增量匯出 JSON 供語料同步。 |
| `edms-doc-downloader` | 公文命名與批次下載助手 | 公文處理 / 批次下載 | Chrome MV3 (ContextMenus + Native Messaging / FSA) | `v1.5.0` | [`browser-extensions/edms-doc-downloader/`](browser-extensions/edms-doc-downloader/README.md) | 支援新竹市府公文編輯系統 (EDMS 簽稿頁與全版檢視頁) 與公文查詢系統 (ODIS 三層 Frameset 電子檔案頁與獨立本文頁)，自動擷取發文日期、完整發文字號與精簡主旨，提供檢視頁解包、HTML 防呆、Magic Bytes 副檔名辨識、Windows Native Messaging 分塊本機存檔與檔案總管反白定位。 |

---

### 5. Meta Muse 實作空間規格 (Meta Muse Spaces)

| 空間 Slug | 空間名稱 | 串聯來源 | 規格版本 | 檔案路徑 | 說明 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ig-threads-complete-spec` | **IG 與 Threads 空間完整設計說明書** | IG + Threads + LikeStash | `IG v2.7 / Threads v3.5` | [`meta-muse/ig-threads-organizer-complete-design-spec.md`](meta-muse/ig-threads-organizer-complete-design-spec.md) | 雙空間統一權威規格：方案 A 60 分鐘整點／半點分階段消化、標籤再生治理與跨平台對齊（方案甲）、IG 方案 C 十分類、UI 四項改善（補齊 Threads v3.4）、LikeStash 串連與從零重建驗收清單 |
| `ig-an-ai-xin-zheng-li` | IG 按愛心整理 | Instagram (`instagram-cli`) | `v2.7` | [`meta-muse/ig-liked-space-design.md`](meta-muse/ig-liked-space-design.md) | 雙來源月窗回溯、方案 A 整點分階段消化、方案 C 十大分類（新增攝影／拍照、好物／購物）、標籤再生治理與跨平台對齊（含 v2.1 基線實作對齊紀錄） |
| `threads-an-ai-xin-zheng-li` | Threads 按愛心整理 | Threads (`threads-cli`) | `v3.5` | [`meta-muse/threads-liked-space-spec.md`](meta-muse/threads-liked-space-spec.md) | 全量歷史愛心回溯、方案 A 半點分階段消化、duplicate fast-skip、`backfill_done` 終局單調、作者串文合併、八大分類、補齊 v3.4 四項改善與 v3.5 跨平台對齊（含 v3.1 無損遷移基線） |
| `db-schema-crosscheck` | 雙空間 Schema 對帳報告與最新 DDL | SQLite Readonly Audit (`ig-schema.sql` / `threads-schema.sql`) | `對帳 v2.1/v3.1｜DDL v2.7/v3.5` | [`meta-muse/db-schema-crosscheck.md`](meta-muse/db-schema-crosscheck.md) | 2026-12-13 D1–D11 對帳報告基線，搭配 2027-01-02 最新唯讀匯出之可重放 SQLite DDL、分類種子與 `app_settings` 鍵清單 |

---

### 6. Obsidian 外掛 (Obsidian Plugins)

> 外掛專案總覽請見 [`obsidian-plugins/README.md`](obsidian-plugins/README.md)。

| 外掛 ID | 外掛名稱 | 適用平台 | 最新版本 | 檔案路徑 | 說明 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `obsidian-dictionary-lookup` | Dictionary Lookup（反白字典查詢） | Desktop & Mobile | `v1.8.0` | [`obsidian-plugins/obsidian-dictionary-lookup/`](obsidian-plugins/obsidian-dictionary-lookup/README.md) | 選取英文單字後透過右鍵選單或指令查詢，支援 Free Dictionary API、Merriam-Webster Collegiate API（含發音播放、用法說明與完整例句），以及桌機專用 Cambridge 英漢繁體雙解內嵌 iframe（手機自動降級並附外部開啟按鈕）。 |

---

## 🔄 版本管理與比對機制

為確保每一版 Prompt 的效果演進可追溯、可對照，本倉庫制定了兩大版本保障機制：

1. **檔案內建 SemVer 與 Changelog 表格**：
   - 每個 Markdown 檔案頂部均有 `version: X.Y.Z` 與 `updated_at`。
   - 檔案文末皆有 `## 版本歷史與變更記錄`，詳細記載每次調優的「修改重點」與「原因」。
2. **歷史版本快照 (Snapshot Archive)**：
   - 當發生重大邏輯調整（Major Update）時，舊版會封存於 `archive/`（例：`archive/python-ml-tutor-v1.0.0.md`），讓使用者不需切換 Git Branch 即可直接開啟雙檔左右並排對照。
3. **Git 歷史追蹤**：
   - 每次版本更新均搭配 Conventional Commits（例如 `update(prompt): refine prompt rules v1.1.0`）。

---

## 🛠️ 規格與維護規範

詳細的 YAML Frontmatter 定義、命名法規、章節結構模板與 AI Agent 協作守則，請參閱：
👉 **[AGENTS.md](AGENTS.md)**

---

## 📄 授權與聲明

本專案採用 [MIT License](LICENSE) 授權開源。歡迎自由引用、修改與分享。
