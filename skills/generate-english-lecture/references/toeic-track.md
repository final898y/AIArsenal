# TOEIC Track Reference Manual (多益商務金色證書專精手冊)

> **本文件用途**：當第二維度判定或使用者指定進入 **TOEIC 視角** 時載入。
> **跨體裁適用邊界**：
> - 若第一維度為 **🅰️ 文本精讀 (`Lecture`)**：於完成公共基礎層後，完整產出下方「模組五～八」。
> - 若第一維度為 **`Grammar` / `Vocab` / `Shadowing` / `Review & Output`**：僅採用本手冊之 **YAML 規格 (`exam: TOEIC`, `level: TOEIC-860+`)** 與相關考點視角（如 Part 5 詞性與搭配詞陷阱、連讀與 Flap T 規律），**嚴禁強行補齊不相關的閱讀理解或長篇模組**。

---

## 1. TOEIC YAML Frontmatter 規格

```yaml
---
title: "TOEIC 金色證書精讀講義：[繁體中文精煉標題，含核心主題或人物/事件]"
aliases: []
source: "[原始影音/文章標題、媒體名稱或 URL]"
category: Language
subcategory: English
exam: TOEIC
level: TOEIC-860+
topic: "[商務主題，如 Supply-Chain / Corporate-Finance / HR-Management / Marketing / Tech-Industry]"
status: learning
created: YYYY-MM-DD
updated: YYYY-MM-DD
review: false
anki-ready: false
dataview: true
tags:
  - lang/en
  - exam/toeic
  - type/lecture
  - topic/[具體主題]
  - skill/shadowing
  - skill/connected-speech
  - skill/toeic-part5-7
---
```

---

## 2. TOEIC 專屬模組詳細內容規範

產出講義時，在完成公共基礎層（模組一：原文、模組二：Readable 潤飾、模組三：10+ 個核心詞彙、模組四：語法長難句）後，接續產出以下多益專屬模組：

### 模組五：職場公式化語塊與連讀語流 (Lexical Chunks & Connected Speech for Shadowing)

#### 1. 核心詞彙語塊與公式化語言 (Lexical Chunks & Formulaic Language)
提取 3~5 組職場預製語塊（Prefabricated Chunks），分類並解構其認知負荷與語用功能：
- **搭配型語塊 (Collocational Chunks)**：如 `strike a balance`, `mitigate supply chain disruption`, `streamline operations`。
- **慣用表達語塊 (Institutionalized Utterances)**：如 `as far as I'm aware`, `to put it mildly`, `it goes without saying`。
- **句型框架語塊 (Sentence Frames)**：如 `Not only did [X], but also [Y]`, `In terms of [X], we should prioritize...`。
- 說明其**語用功能 (Pragmatic Function)**（協商談判、立場陳述、數據回報、轉折論點）與多益聽力常見置換句。

#### 2. 自然語流與發音特徵解析 (Connected Speech Phenomena)
必須標注以下發音規律，並附國際音標 (IPA)：
- **連音 (Linking / Liaison)**：
  - **子音 + 母音 (C + V)**：如 `turn over` $\to$ `/tɜːr.noʊ.vər/`
  - **母音 + 母音 (V + V)**：自然插入滑音 `/j/`（如 `see it` $\to$ `/siː ʲ ɪt/`）或 `/w/`（如 `do it` $\to$ `/duː ʷ ɪt/`）
  - **子音疊合 (Consonant to Consonant)**：相同爆破音僅發後者（如 `bad debt`）
- **弱讀與中性母音 (Weak Forms & Schwa /ə/)**：功能詞弱化（如 `to` $\to$ `/tə/`, `at` $\to$ `/ət/`, `can` $\to$ `/kən/`, `for` $\to$ `/fər/`）。
- **消音與省略 (Elision)**：非重音字尾爆破音 /t/, /d/ 在子音前省略（如 `first draft` $\to$ `/fɜːs dræft/`）。
- **美式閃音 / 彈舌音 (Flap T / Tap T)**：美式發音中夾在兩母音間的非重音 /t/ 或 /d/ 變為快速閃音 `/ɾ/`（如 `strategy` $\to$ `/ˈstræ.ɾə.dʒi/`, `better off` $\to$ `/ˈbe.ɾər.ɔːf/`, `critical` $\to$ `/ˈkrɪ.ɾɪ.kəl/`）。
- **同化 (Assimilation)**：字尾與字首音素相互影響融合（如 `would you` $\to$ `/wʊdʒuː/`, `in case` $\to$ `/ɪŋ keɪs/`）。

#### 3. 跟讀視覺標記譜 (Shadowing Rhythm Notation)
挑選 1~2 組最具跟讀訓練價值的句子，繪製節奏視覺譜：
- **標記符號規範**：
  - `|`：意群停頓（Thought Group Boundary）
  - `_`：連音連結（Linking）
  - **粗體**：核心實詞重音（Sentence Stress / Focus Words）
  - `(括號)`：弱讀或被省略的音節/詞彙
  - `↗`：升調（Rising Intonation）
  - `↘`：降調（Falling Intonation）
- *範例*：`We have to **AN**a_lyze | the **MAR**ket_trend | be(fore) **MA**king_a **DEAL** ↘.`

---

### 模組六：字族擴展與同義抽換 (Word Family & Paraphrasing)
- **字族展開 (Word Family Expansion)**：挑選 2 個核心字，完整列出動詞、名詞、形容詞、副詞形式，附英英精釋與職場例句。
- **多益常見易混淆字 (Confusing Words)**：辨析形近字或意近字（如 `compliment` vs. `complement`, `affect` vs. `effect`, `economic` vs. `economical`）。
- **Part 7 長句同義改寫 (Paraphrasing Skills)**：展示如何將長句進行多益 Part 7 等級的同義換句話說。

---

### 模組七：TOEIC 擬真題型模擬出題 (Realistic Practice Questions)
嚴格仿照多益測驗官方題型，題材取自 Readable 文本：
1. **Part 5 單句填空（共 5 題）**：
   - 包含詞性題 (Parts of Speech) 2 題、文法時態/語態題 1 題、商務搭配詞題 (Collocation) 2 題。
2. **Part 6 段落填空（共 3 題）**：
   - 1 組連貫商務短文（如內部公告、商務 Email），含 2 題單字填空 + 1 題完整句子插入題。
3. **Part 7 閱讀理解（共 4~5 題）**：
   - 包含主旨題 (Main Idea)、細節定位題 (Detail)、NOT 排除題、同義字詞意推論題 (Vocabulary in Context)。

---

### 模組八：答案與精闢詳解 (Answer Keys & Distractor Analysis)
- 每題清楚標示唯一正解選項。
- 提供題幹語意繁體中文翻譯與破題關鍵定位點。
- **干擾項深度剖析 (Distractor Analysis)**：明確指出其餘 3 個選項為何錯誤：
  - 語法錯誤（詞性不合、主謂不一致）
  - 搭配不當（違背常用 Collocations）
  - 語意反向或無中生有（Part 7 常見陷阱）

---

## 3. 品質自檢維度 (Quality Gate Checklist)
- [ ] 核心詞彙達 10 個以上，且均附英英定義與強搭配詞。
- [ ] 發音連讀標記與 Flap T 精準符合美式母語規律。
- [ ] 跟讀節奏譜標記符號完整。
- [ ] Part 5/6/7 每道考題均有唯一客觀正解，且干擾選項具備合理誘答力。
