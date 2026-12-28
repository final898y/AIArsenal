---
id: "edms-doc-downloader"
title: "公文命名與批次下載助手 (EDMS Doc Downloader)"
version: "1.5.0"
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
updated_at: "2026-12-28"
summary: "專為新竹市政府公文系統 (edms.hccg.gov.tw 與 odis.hccg.gov.tw) 設計的 Chrome MV3 擴充套件，支援多頁面跨頁框右鍵自動擷取發文日期、完整發文字號與主旨摘要，一鍵複製命名或批次下載本文與附件並自動建立子資料夾及保留原副檔名。"
---

# 公文命名與批次下載助手 (EDMS Doc Downloader)

> **摘要與用途說明**
> 透過 Chrome Extension Manifest V3 在新竹市政府公文系統 (`edms.hccg.gov.tw`) 的來文頁框 (`iframe`) 或主頁面點擊右鍵，自動解析公文「發文日期（7 碼民國年）」、「來文完整發文字號」與「精簡主旨摘要」，支援即時微調、單鍵複製三種標準命名，並提供自製批次下載功能，自動建立「`日期_摘要`」子資料夾、套用檔名並完整保留原檔案副檔名。

---

## 1. 核心功能 (Key Features)

- **跨系統多頁面與頁框自動適配 (Multi-Page & Frame-Aware Extraction)**：
  - **EDMS 文書編輯頁 (`edms.hccg.gov.tw/DocEditorHome`)**：支援「已開簽稿編輯區（上方浮動捷徑按鈕）」與「全版檢視來文（右側文稿總管 `RadTreeView` 執行期節點備援）」兩種版面。
  - **ODIS 公文查詢／歷史公文檢視頁 (`odis.hccg.gov.tw/USER/USER_SHOW_FRAMESET.aspx` 與 `USER_SHOW_EATTFILE.aspx`)**：自動跨越三層巢狀 `<frameset>` / `<iframe>` 擷取 `#DL_EattList` 與 `USER_LIST_EATT_DownLoad.ashx` 下載端點（含 `UltraWebMenuEATT` 備援），並自動將浮動面板注入至有效內容頁框。
  - **ODIS 獨立本文檢視頁 (`odis.hccg.gov.tw/LIB/GDMS_Viewdi.aspx`)**：支援單頁本文解析與一鍵複製命名。
- **自動三種命名規則 (Auto Naming Rules)**：
  - **資料夾名稱**：`{發文日期}_{內容摘要}`（例：`1151214_115年12月新竹市山坡地非農業使用水土保持計畫委託已完工檢查行程表`）
  - **本文檔名**：`{發文日期}_{完整發文字號}_{內容摘要}`（例：`1151214_北市水保技字第1151218200號_115年12月新竹市山坡地...`）
  - **附件檔名**：`{發文日期}_{完整發文字號}_附件1`、`{發文日期}_{完整發文字號}_附件2`…
- **浮動編輯與勾選面板 (Shadow DOM Floating Panel)**：
  - 採 Shadow DOM 樣式隔離，不干擾公文系統版面，標題列支援滑鼠拖曳、按 `Esc` 關閉。
  - 自動精簡主旨（移除「檢送／函轉／請查照」等公文套語與 Windows 非法字元），亦可一鍵切換回完整主旨或手動微調。
  - 支援勾選／取消勾選要下載的檔案（本文 PDF、各別附件），可針對單一檔案微調檔名，並提供**「顯示／隱藏網址」**、**「複製單筆網址」**與**「複製全部網址」**（含原始 `rawFilename` 屬性提示）方便除錯與核對。
- **檢視頁自動解包、HTML 阻擋與檔頭辨識 (Viewer Unpacking & Magic Bytes Guard)**：
  - 自動偵測公文系統之 `Editor_LIB_Viewer_File` 線上檢視頁，抓取並解析內嵌之真實檔案下載位址 (`contentUrl`)，雙軌（自選母資料夾與 `chrome.downloads`）皆可正確取得原始檔案。
  - 寫檔前檢查 `Content-Type` 與檔案開頭位元組（Magic Bytes / 檔頭特徵，支援 PDF、ZIP/Office/ODF、PNG、JPEG、GIF、OLE2），阻擋誤將登入頁或檢視器 HTML 寫入為損毀檔案，並在伺服器未提供完整檔名或 MIME 時精準還原副檔名。
- **多組常用母資料夾預設組與臨時單次選擇 (Multi-Folder Presets & Ad-Hoc Picker via File System Access API)**：
  - 面板內同時提供**「臨時選擇」**（單次臨時指定任意母資料夾，不影響常用清單，必要時可點「存常用」一鍵轉存為常用）與**「新增常用」**（將多個常用業務資料夾如專案目錄、桌面、OneDrive 或單位共用磁碟儲存為膠囊標籤，透過 IndexedDB 持久化記憶並自動相容遷移舊版設定），支援點擊即時切換、自訂顯示別名（「改名」）、移除與即時顯示寫入權限狀態（「已授權」／「下載時確認權限」）。
  - 下載時直接在所選母資料夾內建立「`日期_摘要`」子資料夾並寫入本文與附件，自動解析 `Content-Disposition` / `Content-Type` / Magic Bytes 保留原副檔名，遇同名檔案自動加上 `(1)` 避免覆蓋。
  - 亦可隨時點選**「Chrome 預設下載」**切回 Chrome 預設下載位置。
- **一鍵開啟剛剛下載位置 (Quick Open Downloaded Folder)**：
  - 下載完成後面板底部自動顯示**「開啟下載位置」**按鈕（並持久化記憶上次下載目標）：
    - **自選母資料夾（本機檔案總管整合模式，推薦）**：透過 `native-host\install.bat` 啟用 Chrome Native Messaging 後，直接呼叫 `explorer.exe /select,"檔案路徑"` 開啟 Windows 檔案總管並反白定位至新建立的子資料夾與下載檔案（與瀏覽器原生「在資料夾中顯示」完全一致），且選擇常用資料夾與存檔皆無需每次重新授權。
    - **Chrome 預設下載模式**：呼叫 `chrome.downloads.show()` 直接開啟 Windows 檔案總管並精準反白定位至新建立的子資料夾與下載檔案。
    - **未安裝本機整合之備援模式**：仍可透過 File System Access API (`showDirectoryPicker`) 自選資料夾存檔。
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
| `nativeMessaging` | 選用功能：連線至本機 `native-host` 腳本，於自選任意母資料夾模式下直接開啟 Windows 檔案總管並反白定位下載檔案。 |
| `https://edms.hccg.gov.tw/*`, `http://edms.hccg.gov.tw/*`, `https://odis.hccg.gov.tw/*`, `http://odis.hccg.gov.tw/*` | 僅限縮於新竹市政府公文編輯系統 (EDMS) 與公文查詢系統 (ODIS) 網域執行頁框與附件擷取，不存取其他網站資料。 |

---

## 3. 安裝與使用步驟 (Installation & Usage)

1. 開啟 Chrome 瀏覽器造訪 `chrome://extensions/`，啟用右上角**「開發人員模式」**。
2. 點選**「載入未封裝項目」**，選擇 `edms-doc-downloader` 資料夾。
3. **（建議）啟用本機檔案總管整合**（讓自選母資料夾可直接「在資料夾中顯示」）：
   - 雙擊執行套件資料夾內的 `native-host\install.bat`（無需系統管理員權限，僅寫入目前使用者 `HKCU` 登錄檔，同時支援 Chrome 與 Edge）。
   - 貼上 `chrome://extensions/` 顯示的 32 碼擴充功能 ID（或在擴充面板內點「複製套件 ID」）按 Enter 即可完成；若要移除可執行 `native-host\uninstall.bat`。
4. 登入並開啟公文系統之文書編輯頁面（含來文頁框）。
5. 在來文頁框或頁面空白處點擊**滑鼠右鍵 → 公文命名與批次下載助手**（或直接點擊 Chrome 右上角擴充套件圖示）：
   - 選擇**「開啟命名與批次下載面板」**：可先點**「臨時選擇」**或**「新增常用」**指定電腦任意母資料夾，微調摘要並勾選要下載的本文與附件，按**「下載已勾選檔案」**即可在該母資料夾下自動建立「`日期_摘要`」子資料夾並完成存檔，完成後可按**「開啟下載位置」**直接開啟 Windows 檔案總管並反白定位該檔案。
   - 或直接選擇**「複製資料夾名稱」**、**「複製本文檔名」**、**「複製附件檔名清單」**、**「一鍵下載全部」**快速執行。

---

## 4. 版本歷史與變更記錄 (Changelog)

| 版本 | 日期 | 修改重點 | 調整動機 / 對照說明 |
| :--- | :--- | :--- | :--- |
| `1.5.0` | `2026-12-28` | 新增多頁面與雙系統支援：擴充 `odis.hccg.gov.tw` 網域權限、新增 ODIS 電子檔案頁 (`USER_SHOW_FRAMESET` / `USER_SHOW_EATTFILE` `#DL_EattList` 與 `USER_LIST_EATT_DownLoad.ashx`) 與獨立本文頁 (`GDMS_Viewdi.aspx`) 解析、新增 `<frameset>` 智慧頁框面板注入，以及 EDMS 全版檢視頁右側文稿總管 (`RadTreeView` MAIN world) 附件備援擷取 | 完整涵蓋日常辦理公文（EDMS 簽稿頁與全版檢視頁）與調閱歷史公文（ODIS 查詢頁與獨立本文頁）之四大實際頁面型態。 |
| `1.4.0` | `2026-12-28` | 新增 Windows Native Messaging 本機整合 (`native-host/`)：支援 512 KB 分塊串流寫檔（突破 PowerShell 5.1 2 MB JSON 與 Chrome 64 MB 限制）、Windows 260 字元路徑保護與檔案總管反白定位；並修正 HTML 檔頭檢查長度、收文文號備援欄位名、跨年日期備援、雙重副檔名、`pendingDownloads` 競態與面板事件監聽器洩漏 | 解決 File System Access API 無法啟動檔案總管與跨工作階段重複授權痛點，同時強化大型公文附件存檔穩定性與邊界防呆。 |
| `1.3.2` | `2026-12-23` | 全面移除右鍵選單、浮動面板按鈕／標籤與說明文件中的所有表情符號與圖示字元，全面改為純文字介面 | 維持公務環境介面簡潔一致，避免不同作業系統或字型渲染表情符號造成排版干擾。 |
| `1.3.1` | `2026-12-23` | 補回「臨時選擇」單次母資料夾挑選按鈕，並於臨時資料夾膠囊提供「存常用」一鍵轉存為常用資料夾功能 | 兼顧「多組常用資料夾快速切換」與「臨時單次指定其他資料夾（不污染常用清單）」兩種使用情境。 |
| `1.3.0` | `2026-12-23` | 新增多組「常用母資料夾」預設組管理（新增、一鍵切換、自訂別名、移除、權限狀態徽章、舊設定自動遷移）與「開啟下載位置」快捷按鈕（雙軌支援 `chrome.downloads.show` 與 `startIn` 子資料夾開啟） | 方便依不同業務類別快速切換歸檔位置，並在下載完成後迅速打開目標資料夾整理或檢視檔案。 |
| `1.2.0` | `2026-12-23` | 新增 `Editor_LIB_Viewer_File` 檢視頁自動解包 (`contentUrl`)、HTML 寫檔阻擋機制、Magic Bytes 檔頭副檔名辨識，以及面板檔案網址檢視與單筆／全部複製功能 | 修正實際於辦公室公文系統下載時，部分連結指向線上檢視頁導致誤存成 HTML 損毀檔之問題，並強化副檔名辨識與網址除錯便利性。 |
| `1.1.0` | `2026-12-22` | 新增「自選母資料夾」功能（File System Access API + IndexedDB 記憶），可直接於任意本機母資料夾下建立子資料夾並存檔（含防覆蓋自動編號） | 突破 `chrome.downloads` 僅能存於預設下載目錄的限制，方便直接歸檔至業務資料夾或轉發共用資料夾。 |
| `1.0.0` | `2026-12-22` | 初版實作 | 完成跨頁框公文資訊解析、Shadow DOM 浮動微調與勾選面板、右鍵單鍵複製及 `chrome.downloads` 自動建資料夾＋原副檔名保留批次下載功能。 |
