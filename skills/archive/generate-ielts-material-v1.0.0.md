---
id: "generate-ielts-material"
title: "IELTS 雅思學術講義生成 (歷史版本快照)"
version: "1.0.0"
type: "skill"
category: "language"
tags:
  - ielts
  - archive
  - deprecated
target_platform: "general"
author: "ai-arsenal"
created_at: "2026-11-14"
updated_at: "2026-11-15"
summary: "【歷史存檔】本技能已被全面升級並整合至 generate-english-lecture 旗艦引擎 (references/ielts-track.md) 中。"
description: "Archived snapshot of the legacy IELTS material generator skill. Fully integrated into generate-english-lecture with Progressive Disclosure."
---

# [ARCHIVED] generate-ielts-material (雅思學術講義生成)

> **歷史版本存檔說明**
> 本 Skill 原用於生成雅思學術向講義。自 2026-11-15 起，已全面整併並升級至主引擎 **`generate-english-lecture`**。
> 所有學術潤飾、同義改寫矩陣 (Paraphrasing Matrix)、Band 8.0 搭配詞、GRA 語法升級對照 (Band 6 vs 8)、Writing Task 2 PEEL 論點鏈與 Speaking Part 2/3 規範，均已完整收錄至：
> `skills/generate-english-lecture/references/ielts-track.md`

---

## 1. 原技能核心模組規範 (Core Modules Summary)

- **模組一：原文保留 (Verbatim Source Material)**：完整保留原始英文學術文本或題目。
- **模組二：可讀精煉版本 (Polished Academic Version)**：學術書面語重組與排版。
- **模組三：核心學術詞彙 (Core Academic Vocabulary)**：收錄 Band 8.0 核心詞彙與搭配詞。
- **模組四：語法多樣性剖析 (Grammatical Range & Syntax)**：長難句拆解與複雜句型改造。
- **模組五：同義改寫矩陣 (Paraphrasing Matrix)**：4 欄對照（原始表達、學術同義詞、片語替換、反向改寫）。
- **模組六：寫作論點鏈 (Writing Task 2 PEEL Argumentation)**：Point, Explanation, Example, Link 論點展開。
- **模組七：口說專項應答 (Speaking Part 2/3 Cue Card & Discussion)**：高分觀點與語料。

---

## 2. 替代與調用指引 (Successor & Invocation)

如需生成雅思學習講義，請直接調用：
- **`generate-english-lecture`**
  - 動態加載手冊：`skills/generate-english-lecture/references/ielts-track.md`
