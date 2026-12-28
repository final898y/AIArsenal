# Privacy Policy — 公文命名與批次下載助手 (EDMS Doc Downloader)

**Last updated:** 2026-12-28

## 繁體中文聲明

**公文命名與批次下載助手 (EDMS Doc Downloader)** 非常重視您的隱私與資料安全：

1. **不收集與不傳輸資料**：本擴充功能**不會**收集、追蹤、出售或傳輸任何個人資料、帳號憑證、瀏覽紀錄或公文內容至任何外部伺服器或第三方服務。
2. **純本機處理**：當您主動點擊右鍵選單或工具列圖示時，本擴充功能僅於瀏覽器記憶體中暫時讀取當前公文系統頁面（`edms.hccg.gov.tw` 與 `odis.hccg.gov.tw`）之發文日期、發文字號、主旨與附件連結，用以產生標準化檔名並下載檔案至您的本機電腦。
3. **本機儲存項目**：
   - 使用瀏覽器本機 `IndexedDB` 僅保存您自行設定的「常用母資料夾名稱／參考」與「上次下載位置紀錄」，完全不會同步或上傳至雲端。
   - 使用 `chrome.storage.session` 暫存進行中的批次下載重新命名對應表，該資料僅存在記憶體中，並於分頁或瀏覽器關閉時自動清除。
4. **選用本機整合**：若您選擇安裝本機檔案總管整合腳本 (`native-host`)，擴充功能僅會在本機與該腳本通訊以寫入您指定的本機資料夾及開啟 Windows 檔案總管，不涉及任何網路對外傳輸。
5. **無第三方分析與廣告**：本擴充功能不使用任何分析工具 (Analytics)、追蹤碼、廣告或第三方外部 API。
6. **資料刪除**：您可隨時於擴充功能面板中移除已儲存的常用資料夾，或直接移除本擴充功能，所有本機暫存資料皆會隨之清除。
7. **聯絡方式**：如對本隱私權政策有任何疑問，請透過本專案 GitHub Issues 或商店頁面所列之開發者電子信箱與我們聯繫。

---

## English Version

**EDMS Doc Downloader (公文命名與批次下載助手)** respects your privacy and processes all data strictly on your local device:

1. **No Data Collection or Off-Device Transmission**: This extension does **not** collect, log, sell, or transmit any personal information, credentials, browsing history, or document contents to any external server or third party.
2. **Local-Only Processing**: Only when explicitly triggered by the user, the extension transiently reads document metadata (issue date, document number, subject, and attachment links) on supported Hsinchu City Government portals (`edms.hccg.gov.tw` and `odis.hccg.gov.tw`) to generate standardized filenames and save files locally.
3. **Local Storage**:
   - Browser `IndexedDB` is used solely to remember user-selected favorite folder presets and the most recent download location locally on your device.
   - `chrome.storage.session` is used strictly for temporary in-memory filename mappings during active batch downloads and is automatically cleared when the tab or browser closes.
4. **Optional Native Messaging**: If the user opts to install the companion local Windows script (`native-host`), the extension communicates exclusively with that local host to save files to user-chosen local directories and reveal them in Windows File Explorer. No data leaves the user's computer.
5. **No Third-Party Services**: This extension uses no analytics, tracking scripts, advertising networks, or external APIs.
6. **Data Deletion**: Users can remove saved folder presets at any time inside the extension panel or uninstall the extension to remove all locally stored data.
7. **Contact**: For privacy inquiries, please contact the developer via the support email or repository link listed on the Chrome Web Store page.
