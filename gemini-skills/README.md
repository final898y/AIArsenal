# 🌐 Google Gemini 網頁版專用技能庫 (Gemini Web Skills)

> 本目錄專門存放**可一鍵上傳至 Google Gemini 網頁版「技能 (Skills)」**之純淨技能包。

---

## 📌 與 `skills/` 目錄之分工差異

| 維度 | `skills/`（本機 Agent 專用） | `gemini-skills/`（Google Gemini 網頁版專用） |
| :--- | :--- | :--- |
| **適用環境** | Antigravity / Claude Code / 本機 CLI Agent | Google Gemini 網頁版「技能」功能 |
| **指令碼與聯網** | 可包含 `scripts/`（如爬蟲、自動語料同步）與原始 `data/*.json` | **嚴禁**包含聯網指令碼、CLI 指令或 `.pyc` 等隱藏二進位檔 |
| **目錄結構** | 完整工程結構（`SKILL.md` + `scripts/` + `data/` + `references/`） | 輕量純淨結構（僅 `SKILL.md` + `references/*.md`） |
| **同步機制** | 語料更新主入口（執行本機腳本更新） | 由本機腳本自動同步最新 `references/*.md`，免手動整理 |

---

## 📑 技能索引目錄 (Gemini Web Skills Index)

| 技能資料夾 | 技能名稱 | 對應本機技能 | 最新同步日期 | 說明 |
| :--- | :--- | :--- | :--- | :--- |
| [`draft-hccg-press-release/`](draft-hccg-press-release/SKILL.md) | 新竹市政府新聞稿撰寫技能 | [`skills/draft-hccg-press-release/`](../skills/draft-hccg-press-release/SKILL.md) | `2026-12-22` | 零腳本、零 CLI 指令，內含最新首長稱謂覆寫層、五大分類體例與 90 篇官網語料摘要。 |

---

## 🚀 上傳至 Google Gemini 網頁版步驟

1. 在 Google Gemini 網頁版前往**「技能」**頁面。
2. 點選頂端**「建立」→「上傳」**圖示。
3. 直接選取本目錄下的目標技能資料夾（例如 `gemini-skills/draft-hccg-press-release`），系統會一併帶入 `SKILL.md` 與 `references/` 內的所有參考檔案。
4. 確認無誤後點選**「建立」**即可啟用。

> **維護提示**：日後在本機執行 `python skills/draft-hccg-press-release/scripts/sync_corpus.py fetch --limit 15` 更新官網新聞時，腳本會自動將最新產出的 `references/*.md` 同步複製到 `gemini-skills/draft-hccg-press-release/references/`，您只需重新上傳該資料夾即可讓 Gemini 網頁版同步升級。
