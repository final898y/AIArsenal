# TOEFL Track Reference Manual (托福 iBT 100+ 學術講座與新制題型專精手冊)

> **本文件用途**：當第二維度判定或使用者指定進入 **TOEFL 視角** 時載入。
> **跨體裁適用邊界**：
> - 若第一維度為 **🅰️ 文本精讀 (`Lecture`)**：於完成公共基礎層後，完整產出下方「模組五～七」。
> - 若第一維度為 **`Grammar` / `Vocab` / `Shadowing` / `Review & Output`**：僅採用本手冊之 **YAML 規格 (`exam: TOEFL`, `level: TOEFL-100+`)** 與相關學術視角（如長難句拆解邏輯、講座速記符號、新制學術討論要求），**嚴禁強行補齊不相關的模組**。

---

## 1. TOEFL YAML Frontmatter 規格

```yaml
---
title: "TOEFL 高分精讀講義：[繁體中文精煉標題，含學科領域與探討主題]"
aliases: []
source: "[原始講座/文章來源、Scientific American、真題編號或 URL]"
category: Language
subcategory: English
exam: TOEFL
level: TOEFL-100+
topic: "[學科領域，如 Astronomy / Evolutionary-Biology / Geology / Archaeology / Psychology]"
status: learning
created: YYYY-MM-DD
updated: YYYY-MM-DD
review: false
anki-ready: false
dataview: true
tags:
  - lang/en
  - exam/toefl
  - type/lecture
  - topic/[具體主題]
  - skill/academic-discussion
  - skill/lecture-note-taking
  - skill/sentence-insertion
---
```

---

## 2. TOEFL 專屬模組詳細內容規範

產出講義時，在完成公共基礎層（模組一：原文、模組二：Readable 潤飾、模組三：核心學術詞彙、模組四：高級長難句）後，接續產出以下托福專屬模組：

### 模組五：學術講座路標詞與速記系統 (Lecture Signposts & Shorthand Note-taking)
托福聽力與綜合任務的核心是掌握北美大學課堂演講的結構推進。
本模組拆解教授講課常用的「路標信號詞 (Signposts)」與「速記符號系統」：

#### 1. 講座四大路標詞拆解 (Lecture Signposts)
- **概念定義與強調 (Definition & Emphasis)**：如 *What we really mean by [X] is...*, *It is essential to recognize that...*, *Keep in mind that...*
- **思維轉折與假設破除 (Contrast & Myth-busting)**：如 *Now, conventional wisdom suggests..., but surprisingly...*, *That sounds reasonable at first glance, but there is a catch...*
- **因果機制推導 (Causation & Mechanism)**：如 *This phenomenon directly triggers...*, *What accounts for this abrupt shift is...*
- **話題過渡與組織推進 (Topic Transition)**：如 *Let's shift our focus to...*, *This brings us to the next phase...*

#### 2. 雙欄速記筆記示範 (Double-entry Shorthand System)
提供該篇素材的托福聽力速記示範，使用標準筆記速記符號：
- **速記符號表**：
  - `+` / `-`（提升/下降、正面/負面）
  - `∵` / `∴`（因為 / 所以）
  - `→`（導致 / 觸發）
  - `w/`（伴隨 with）、`w/o`（缺乏 without）
  - `vs`（對立、相互抗衡）
  - `?`（教授存疑、未決爭議）
  - `!`（考點強調、核心結論）
- **雙欄對照範例**：
  | 聽力教授講話內容 (Lecture Segment) | 托福考生速記筆記 (Cornell/Split Notes) |
  | :--- | :--- |
  | "Due to sudden volcanic ash blocking sunlight, global temperatures dropped significantly, which eventually led to the collapse of the local vegetation." | `volcanic ash → block sunlight` <br> `temp ↓↓ ∴ veg collapse` |

---

### 模組六：托福特色閱讀題型模擬 (TOEFL Reading Signature Drills)
依據素材設計托福測驗中最具鑑別度的三大特色題型：

#### 1. 句子插入題 (Sentence Insertion Drill)
- 在 Readable 文本中挑選一段，標注四個插入點標記：`[A]`, `[B]`, `[C]`, `[D]`。
- 提供一道待插入句子（Target Sentence），測驗篇章連貫性。
- **詳解**：拆解前後照應線索（如代名詞 *these findings*、轉折連詞 *consequently*、邏輯時序）。

#### 2. 文章總結題 (Summary Question - 6 選 3)
- 模擬托福閱讀最後一題（高難度題型）：
  - 提供 6 個選項。
  - **正解 3 項**：概括文章三大核心論點。
  - **干擾項 3 項**：
    - 1 項「次要細節干擾項 (Minor Detail)」（敘述符合原文，但僅為支撐細節，非主旨）。
    - 2 項「錯誤扭曲干擾項 (Inaccurate/Contradictory Statement)」。
- **詳解**：明確辨析「核心觀點 vs. 次要細節」的邊界，強化辨識文章宏觀骨架能力。

#### 3. 語境詞彙推斷題 (Vocabulary in Context)
- 挑選 2 個在學術語境下具有特殊含義的詞彙，測驗從上下文推敲字義的能力（4 選 1）。

---

### 模組七：新制學術討論寫作 (Writing for an Academic Discussion)
托福新制必考題型，模擬 10 分鐘 100~130 字的線上學術研討發表：

1. **情境設計 (Discussion Prompt)**：
   - **Professor**：引導出與文章核心主題相關的爭議性議題（如 AI 倫理、政府應否資助基礎科學等）。
   - **Student 1 (Clarice)**：簡短表達支持方觀點（約 25~30 字）。
   - **Student 2 (Paul)**：簡短表達反對方觀點（約 25~30 字）。
2. **滿分示範回答 (Sample Response - Score 5/5)**：
   - 撰寫一篇約 110~130 字的高分回答。
   - **架構要求**：
     - 開門見山明確表態（回應教授問題，並點評同學觀點）。
     - **提出全新個人視角或論據 (Novel Contribution)**（不重複 Student 1 或 2 的例子）。
     - 展現精準語法結構與學術詞彙多樣性。

---

## 3. 品質自檢維度 (Quality Gate Checklist)
- [ ] 路標詞清楚標注語篇功能（因果、轉折、強調、過渡）。
- [ ] 句子插入題四個標記點位置合理，具有嚴格邏輯唯一解。
- [ ] 文章總結題精準區分「核心主旨」與「次要細節陷阱」。
- [ ] 學術討論寫作範例具備新論據，嚴格控制在 100~130 字且結構緊湊。
