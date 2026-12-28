# Chrome Web Store Listing — 公文命名與批次下載助手 (EDMS Doc Downloader)

> Last Updated: 2026-12-28

## Store Listing

**Extension Name** [REQUIRED]
<!-- Must match manifest.json "name". Max 75 characters. -->
公文命名與批次下載助手 (EDMS Doc Downloader)

**Short Description** [REQUIRED]
<!-- Max 132 characters. Shown in search results and tiles. Be specific about function. -->
在公文系統頁框點擊右鍵，自動擷取發文日期、完整發文字號與主旨摘要，一鍵複製資料夾/檔名或批次下載本文與附件並自動建立資料夾及保留原副檔名。

**Detailed Description** [REQUIRED]
<!-- Plain text with line breaks (CWS strips Markdown). User-benefit focused; no implementation details. -->
專為新竹市政府公文系統（文書編輯與公文查詢頁面）打造的公文歸檔助手，幫您自動擷取公文日期、完整發文字號與精簡主旨，一鍵完成標準化命名與本文、附件批次下載。

主要功能：
- 自動擷取公文欄位：在公文編輯頁、全版檢視頁或歷史公文查詢頁點擊右鍵（或工具列圖示），自動辨識 7 碼民國發文日期、完整發文字號與精簡主旨。
- 三種標準命名一鍵複製：自動產生「日期_摘要」資料夾名、「日期_文號_摘要」本文檔名，以及「日期_文號_附件N」附件清單，並可在面板中即時微調或切換回完整主旨。
- 本文與附件批次下載：自由勾選要下載的本文與附件，下載時自動建立「日期_摘要」子資料夾、套用標準檔名、保留原始檔案副檔名（如 PDF、DOCX、XLSX、ODT、ZIP 等），並自動略過異常網頁內容避免存成損毀檔案。
- 多組常用與臨時資料夾切換：可記住多組常用業務資料夾一鍵切換，或單次臨時選擇任意資料夾存檔，也可隨時切回 Chrome 預設下載位置；下載完成後可一鍵開啟資料夾檢視檔案。
- 選用本機檔案總管定位：搭配選用的 Windows 本機整合工具，下載完成後可直接開啟檔案總管並反白定位新建立的檔案。

使用方式：
1. 登入新竹市政府公文系統並開啟任一公文編輯頁或公文查詢電子檔案頁。
2. 在頁面點擊滑鼠右鍵選擇「公文命名與批次下載助手」，或點擊瀏覽器右上角的擴充功能圖示開啟面板。
3. 確認或微調發文日期、發文字號與摘要，勾選需要下載的檔案並選擇儲存位置。
4. 按下「下載已勾選檔案」，系統即會自動建立子資料夾並完成命名存檔。

隱私與權限說明：
本擴充功能僅在新竹市政府公文系統網域運作，所有公文解析、命名與檔案下載均在您的電腦本機完成，絕不收集、記錄或上傳任何公文內容與個人資料至外部伺服器。

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
自動擷取新竹市政府公文系統頁面中的發文日期、發文字號與主旨，協助使用者依固定規則命名並批次下載公文本文與附件。
(English: Automatically extracts issue date, document number, and subject from Hsinchu City Government's official document system to rename and batch-download documents and attachments.)

**Primary Language** [REQUIRED]
Chinese (Traditional) — 繁體中文

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ⬜ Not created | *(建議使用無個資測試畫面擷取浮動面板全貌)* |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ⬜ Not created | *(建議擷取右鍵選單快速複製與 Toast 提示)* |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ⬜ Not created | *(建議擷取 ODIS 歷史公文查詢頁面板畫面)* |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |

### Screenshot Notes
- **請務必使用模擬測試公文擷取截圖**，切勿在商店截圖中露出真實承辦人姓名、電話、電子信箱或非公開公文內容。
- 截圖尺寸須精準為 `1280×800` 或 `640×400`（PNG 或 24-bit JPEG，無透明背景）。

---

## Permissions Justification

<!-- Copy-paste directly into Chrome Web Store Developer Dashboard (English recommended for faster review). -->

| Permission | Type | Justification |
|------------|------|---------------|
| `contextMenus` | permissions | Adds a right-click menu ("公文命名與批次下載助手") on official document pages and iframes so users can open the naming/download panel, copy standardized folder/file names, or trigger a one-click batch download. |
| `scripting` | permissions | Reads document metadata (issue date, document number, subject) and attachment download links from the document viewer frames, and injects the floating editing panel and confirmation toast notification when triggered by the user. |
| `downloads` | permissions | Initiates batch downloads of selected official document files and attachments and uses `onDeterminingFilename` to place them into a standardized subfolder while preserving original file extensions. |
| `storage` | permissions | Temporarily stores active batch-download filename mappings in `chrome.storage.session` so each downloaded file is renamed accurately; entries are automatically cleaned up when the tab closes or expires. |
| `activeTab` | permissions | Allows the extension to inspect the currently active tab only when the user explicitly clicks the toolbar icon or chooses a context menu action. |
| `nativeMessaging` | permissions | Optional feature: communicates with a user-installed local Windows helper script so users who save files to custom local folders can open Windows File Explorer directly with the newly saved file highlighted. The extension works fully without installing the native host. |
| `https://edms.hccg.gov.tw/*`, `http://edms.hccg.gov.tw/*` | host_permissions | Limits document parsing and attachment retrieval strictly to the Hsinchu City Government Electronic Document Management System (EDMS). |
| `https://odis.hccg.gov.tw/*`, `http://odis.hccg.gov.tw/*` | host_permissions | Limits historical document and attachment retrieval strictly to the Hsinchu City Government Official Document Inquiry System (ODIS). |

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | — | No |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | No | No | — | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | No | No | — | No |
| Website content | No | No | Document text is read transiently in-memory only when triggered by the user to generate local filenames; never collected or transmitted off-device. | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://github.com/<your-github-username>/AIArsenal/blob/main/browser-extensions/edms-doc-downloader/PRIVACY.md`
*(請於正式提交前將 `<your-github-username>` 替換為您的實際公開 GitHub 網址，並確認未登入狀態下可直接瀏覽、無 404)*

---

## Distribution

- **Visibility**: **Unlisted（建議：不公開，僅限持有連結之機關同仁安裝）** 或 Public
- **Regions**: Taiwan（或 All regions）

## Developer Info

- **Publisher Name** [REQUIRED]: *(請填入您的開發者顯示名稱)*
- **Contact Email** [REQUIRED]: *(請填入可接收 Google 通知的電子信箱)*
- **Support URL / Email** [RECOMMENDED]: *(可填 GitHub Issues 連結或電子信箱)*
- **Homepage URL** [RECOMMENDED]: *(可填 GitHub 倉庫連結)*

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| `1.5.0` | `2026-12-28` | Initial store-ready package: supports EDMS (editing & full-view) and ODIS (frameset & standalone viewer), multi-folder presets, optional Native Messaging Explorer integration, and 16/48/128 PNG icons. | Draft |

---

## Review Notes (For Chrome Web Store Reviewers)

### Testing Instructions
This extension is a specialized productivity tool built for employees of the Hsinchu City Government (Taiwan) to organize and batch-download official documents from two internal government web portals (`edms.hccg.gov.tw` and `odis.hccg.gov.tw`). Because both portals require government employee authentication and/or intranet access, external reviewers cannot log in to the live portals directly.

- All document parsing and file downloads occur strictly on the user's local machine using the user's existing authenticated browser session.
- No data is sent to any external or third-party server.
- The `nativeMessaging` permission is strictly optional for Windows users who choose to install the companion local script to reveal downloaded files in Windows File Explorer; core functionality works using Chrome's built-in `chrome.downloads` API and File System Access API without the native host.
- Please refer to the attached store screenshots showing the floating panel, standardized naming preview, and batch download workflow.

### Known Issues / Limitations
- Only intended for Hsinchu City Government EDMS and ODIS web portals.
- The optional Windows native host (`native-host/`) is intentionally excluded from the Chrome Web Store ZIP package and distributed separately via GitHub.
