---
id: "edms-doc-downloader"
title: "公文命名與批次下載助手 (EDMS Doc Downloader)"
version: "1.1.0"
type: "extension"
category: "productivity"
tags:
  - chrome-extension
  - edms
  - hccg
  - document-management
  - batch-download
target_platform: "chrome-extension"
author: "AIArsenal"
created_at: "2026-12-22"
updated_at: "2026-12-22"
summary: "專為新竹市政府公文系統 (edms.hccg.gov.tw) 設計的 Chrome MV3 擴充套件，支援頁框右鍵自動擷取發文日期、完整發文字號與主旨摘要，一鍵複製命名或批次下載本文與附件並自動建立子資料夾及保留原副檔名。"
---

# 公文命名與批次下載助手 (EDMS Doc Downloader)

> **摘要與用途說明**
> 透過 Chrome Extension Manifest V3 在新竹市政府公文系統 (`edms.hccg.gov.tw`) 的來文頁框 (`iframe`) 或主頁面點擊右鍵，自動解析公文「發文日期（7 碼民國年）」、「來文完整發文字號」與「精簡主旨摘要」，支援即時微調、單鍵複製三種標準命名，並提供自製批次下載功能，自動建立「`日期_摘要`」子資料夾、套用檔名並完整保留原檔案副檔名。

---

## 1. 核心功能 (Key Features)

- **跨頁框右鍵解析 (Frame-Aware Extraction)**：無論在來文 `iframe` (`#MainContent_EDOC_Area`) 內或主頁面 (`DocEditorHome`) 點擊右鍵（或直接點擊瀏覽器工具列圖示），皆可自動擷取公文本文與附件清單。
- **自動三種命名規則 (Auto Naming Rules)**：
  - **資料夾名稱**：`{發文日期}_{內容摘要}`（例：`1151214_115年12月新竹市山坡地非農業使用水土保持計畫委託已完工檢查行程表`）
  - **本文檔名**：`{發文日期}_{完整發文字號}_{內容摘要}`（例：`1151214_北市水保技字第1151218200號_115年12月新竹市山坡地...`）
  - **附件檔名**：`{發文日期}_{完整發文字號}_附件1`、`{發文日期}_{完整發文字號}_附件2`…
- **浮動編輯與勾選面板 (Shadow DOM Floating Panel)**：
  - 採 Shadow DOM 樣式隔離，不干擾公文系統版面，標題列支援滑鼠拖曳、按 `Esc` 關閉。
  - 自動精簡主旨（移除「檢送／函轉／請查照」等公文套語與 Windows 非法字元），亦可一鍵切換回完整主旨或手動微調。
  - 支援勾選／取消勾選要下載的檔案（本文 PDF、各別附件），並可針對單一檔案微調檔名。
- **自選母資料夾直接建子資料夾存檔 (Custom Parent Directory via File System Access API)**：
  - 面板內提供**「📂 選擇母資料夾」**按鈕，可自由選擇電腦中任意位置（如 D 槽、桌面、OneDrive 或單位共用磁碟）作為母資料夾，並自動透過 IndexedDB 記憶上次選擇位置。
  - 下載時直接在該母資料夾內建立「`日期_摘要`」子資料夾並寫入本文與附件，自動解析 `Content-Disposition` / `Content-Type` 保留原副檔名，遇同名檔案自動加上 `(1)` 避免覆蓋。
  - 亦可隨時點「重設為預設下載資料夾」退回 Chrome 預設下載位置。
- **自製批次下載與副檔名保留 (Smart Batch Download)**：
  - 透過 `chrome.downloads` 搭配 `onDeterminingFilename` 攔截本套件發起的下載，沿用既有登入 Session Cookie，自動於 Chrome 預設下載目錄下建立子資料夾並重新命名。
  - 自動依據伺服器回傳檔名 (`Content-Disposition`) 與 MIME 類型辨識原始副檔名（`.pdf`、`.docx`、`.xlsx`、`.zip`、`.odt`、`.jpg` 等），絕不寫死副檔名。
- **右鍵快速動作與 Toast 確認 (Context Menu Quick Actions)**：提供直接複製資料夾名稱、本文檔名、附件檔名清單與一鍵下載全部，每次操作皆顯示 Toast 回饋。

---

## 2. 權限聲明 (Permissions)

| 權限 / 範圍 | 用途說明 |
| :--- | :--- |
| `contextMenus` | 在網頁與頁框 (`frame`) 右鍵選單建立「公文命名與批次下載助手」功能項目。 |
| `scripting` | 擷取來文 `iframe` 內文、主頁面附件連結，並注入 Shadow DOM 浮動面板與 Toast 通知。 |
| `downloads` | 發起本文與附件下載，並透過 `onDeterminingFilename` 自動建立子資料夾、套用檔名與保留原副檔名。 |
| `storage` | 使用 `chrome.storage.session` 暫存進行中的批次下載重新命名對應表，分頁關閉時自動清理。 |
| `activeTab` | 允許在使用者主動觸發右鍵選單或點擊工具列圖示時，存取目前作用中分頁。 |
| `https://edms.hccg.gov.tw/*`, `http://edms.hccg.gov.tw/*` | 僅限縮於新竹市政府公文系統網域執行頁框與附件擷取，不存取其他網站資料。 |

---

## 3. 安裝與使用步驟 (Installation & Usage)

1. 開啟 Chrome 瀏覽器造訪 `chrome://extensions/`，啟用右上角**「開發人員模式」**。
2. 點選**「載入未封裝項目」**，選擇 `browser-extensions/edms-doc-downloader` 資料夾。
3. 登入並開啟公文系統之文書編輯頁面（含來文頁框）。
4. 在來文頁框或頁面空白處點擊**滑鼠右鍵 → 公文命名與批次下載助手**（或直接點擊 Chrome 右上角擴充套件圖示）：
   - 選擇**「📋 開啟命名與批次下載面板」**：可先點**「📂 選擇母資料夾」**指定電腦任意位置（選一次後會自動記憶），微調摘要並勾選要下載的本文與附件，按**「⬇️ 下載已勾選檔案」**即可在該母資料夾下自動建立「`日期_摘要`」子資料夾並完成存檔。
   - 或直接選擇**「📁 複製資料夾名稱」**、**「📄 複製本文檔名」**、**「📎 複製附件檔名清單」**、**「⬇️ 一鍵下載全部」**快速執行。

---

## 4. 版本歷史與變更記錄 (Changelog)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `1.1.0` | `2026-12-22` | 新增「自選母資料夾」功能（File System Access API + IndexedDB 記憶），可直接於任意本機母資料夾下建立子資料夾並存檔（含防覆蓋自動編號） | 突破 `chrome.downloads` 僅能存於預設下載目錄的限制，方便直接歸檔至業務資料夾或轉發共用資料夾。 |
| `1.0.0` | `2026-12-22` | 初版實作 | 完成跨頁框公文資訊解析、Shadow DOM 浮動微調與勾選面板、右鍵單鍵複製及 `chrome.downloads` 自動建資料夾＋原副檔名保留批次下載功能。 |
