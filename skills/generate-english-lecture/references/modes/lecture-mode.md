# Lecture Mode Manual (語篇輸入精讀體裁手冊)

> **適用對象**：單篇完整英文語料或需要深度精讀的閱讀／聽力講義（新聞、評論、Podcast/影片逐字稿、學術論文、書籍章節）。
> **歸檔路徑**：`03_TOEIC/Lectures/`、`04_IELTS/Academic_Reading/`、`08_TOEFL/Lectures/`、`09_General_Lectures/`、`07_Books/<Book_Name>/`。
> **YAML `type` 標籤**：`type/lecture`（若為書籍連載則額外加 `type/series-lecture`）。

---

## 1. 適用判定與核心目標

- **目標**：將一篇完整英文輸入轉化為高密度的可理解輸入 (Comprehensible Input)，兼顧原文保真、詞彙搭配深化、長難句拆解與目標考試題型實戰。
- **既有精讀講義重構 (Mode B - Refactor)**：若輸入已經是一份「文本精讀講義」（例如舊版 `2026.06.20` 風格講義），執行**內容繼承 + 深度補全 + 勘誤審查**：
  - 100% 繼承原講義的核心文章與已列單字清單（不可任意丟棄替換；原列少於 8 個才從原文補足至 8~10 個）。
  - 檢查原講義既有解析有無誤區（如詞義與原文語境不符、中式搭配詞、語法標籤錯誤），予以修正並標註。

---

## 2. 標準模組骨架 (Modules 1–4 + Track Modules)

### 模組一：原文保留 (Verbatim Source Material)
- 100% 完整保留原始英文語料（不擅自刪減句子）；若為既有講義，提取其原始文章／文本段落。

### 模組二：可讀精煉版本 (Polished Readable Version)
- 針對口語逐字稿或排版雜亂之文本，進行意群切分、標點與複合詞連字號優化、消除口吃贅詞（`um`, `you know` 等重複），並於文末以簡短註記說明修訂處。

### 模組三：核心詞彙與強搭配詞 (Core Vocabulary & Collocations)
- 收錄 **8~10 個**（TOEIC 軌道建議 10 個）具備高遷移價值的語境核心詞。
- 每個詞彙必須包含 **5 大標準欄位**：
  1. `IPA 國際音標` + `詞性 (POS)`
  2. `英英精準釋義`（須貼合該詞在原文中的語境詞義）
  3. `2 組強搭配詞 (Collocations)`（符合真實語料庫，嚴禁中式英文）
  4. `2 個繁中情境例句`（盡量涵蓋原文語境與實際應用場景）
  5. `語用／考點備註`（如常見易混淆字、正式度提醒）

### 模組四：高級長難句與語法多樣性剖析 (Grammatical Range & Syntax)
- 從原文挑選 **2~3 個**最具句法學習價值的長難句（若有既有講義之句型解析則全數繼承深化）。
- 拆解結構：**主幹 (Main Clause)** + **從屬／修飾成分 (Modifiers / Subordinate Clauses)** + **語意邏輯連接** + **句型仿寫／改造示範 (Sentence Transformation)**。

### 模組五～九：載入對應考試軌道手冊 (Track-Specific Modules)
依據第二維度選擇的考試軌道，載入並產出對應的專屬模組：
- `TOEIC` $\to$ [`../toeic-track.md`](../toeic-track.md)（職場語塊、連讀與跟讀視覺譜、字族與同義抽換、Part 5/6/7 模擬題與干擾項剖析）
- `IELTS` $\to$ [`../ielts-track.md`](../ielts-track.md)（4 欄同義改寫矩陣、GRA Band 6 vs 8、Task 2 PEEL 論點鏈、Speaking Part 2/3、閱讀題）
- `TOEFL` $\to$ [`../toefl-track.md`](../toefl-track.md)（講座路標詞與雙欄速記、句子插入 `[A][B][C][D]`、6 選 3 總結、新制學術討論）
- `General` $\to$ [`../general-track.md`](../general-track.md)（3 欄正式度切換矩陣、自然口語節奏指引、雙向實戰應用、思辨問題）
- 若為書籍或連續課程章節，額外疊加 [`../series-mode.md`](../series-mode.md)。
