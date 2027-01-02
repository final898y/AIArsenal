# 🌌 Meta Muse 實作空間規格庫 (Meta Muse Spaces)

> 本目錄收錄由 **Meta Muse** 建置與維運之「IG 按愛心整理」與「Threads 按愛心整理」雙空間設計規格、唯讀匯出 SQLite Schema DDL 與對帳報告。由於 Instagram 與 Threads 官方均不提供個人收藏讀取 API 且禁止外部爬蟲，上游由 Meta Muse 內建唯讀工具（`instagram-cli`、`threads-cli`、`hatch-zeitgeist`）採**方案 A（回溯優先、60 分鐘整點／半點分階段消化）**抓取並維護本地正規化 SQLite 資料庫，並透過每 6 小時排程（`likestash_sync.py`）單向推送至獨立網站 **LikeStash**（`likestash.final898y.com`）。

---

## 📑 空間規格與架構文件索引 (Specifications & Schema Index)

| 識別碼 / 空間 Slug | 文件名稱 | 對應平台 / 技術棧 | 版本 | 檔案路徑 | 說明 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ig-threads-complete-spec` | **IG 與 Threads 空間完整設計說明書（雙空間統一權威版）** | IG + Threads + LikeStash | `IG v2.7 / Threads v3.5` (2027-01-02) | [`ig-threads-organizer-complete-design-spec.md`](ig-threads-organizer-complete-design-spec.md) | **零記憶從零重建主規格**：涵蓋帳號／Connector／密鑰權限、統一資料庫設計、方案 A 速率與排程節奏、縮圖管線、標籤治理與跨平台對齊（方案甲）、IG 方案 C 十分類、UI 四項改善（補齊 Threads v3.4 紀錄）、LikeStash 串連、排程維運、已知坑全集與驗收清單。 |
| `ig-an-ai-xin-zheng-li` | IG 按愛心／珍藏整理空間規格 | Instagram (`instagram-cli`) | `v2.7` (含 `v2.1` 基線) | [`ig-liked-space-design.md`](ig-liked-space-design.md) | 2026-01-01 起雙來源月窗回溯（603 則快照）、方案 A 整點 60 分鐘 tick、媒體理解補齊、方案 C 十大分類（新增攝影／拍照、好物／購物）、標籤再生治理（3 則晉升）與跨平台對齊；保留 v2.1 基線實作與唯讀實查紀錄。 |
| `threads-an-ai-xin-zheng-li` | Threads 按愛心整理空間規格 | Threads (`threads-cli`) | `v3.5` (含 `v3.1` 基線) | [`threads-liked-space-spec.md`](threads-liked-space-spec.md) | 全量歷史愛心回溯（1,581／1,718 則快照）、方案 A 半點 60 分鐘 tick、duplicate fast-skip（上限 5 頁）、`backfill_done` 終局單調、作者串文合併、八大分類、純文字本地預篩補圖、補齊 v3.4 四項 UI 改善與 v3.5 跨平台對齊；保留 v3.1 無損遷移實查紀錄。 |
| `db-schema-crosscheck` | IG／Threads SQLite Schema 與規格對帳報告 | SQLite Readonly Audit (`D1–D11`) | `v2.1 / v3.1 基線` (2026-12-13) | [`db-schema-crosscheck.md`](db-schema-crosscheck.md) | D1–D11 雙空間收尾對齊之唯讀實查基線報告（17 張物理表、欄位預設值、索引、FTS5 落盤與媒體語意零違規）；後續新增分類與 `app_settings` 鍵請見統一主規格。 |
| `ig-schema-sql` | IG 空間 SQLite 完整 DDL 與種子匯出 | SQLite (`app.db` Readonly Export) | `v2.7` (2027-01-02) | [`ig-schema.sql`](ig-schema.sql) | IG 空間正式庫 `sqlite_master` 唯讀匯出可重放 DDL（8 張應用表、FTS5 虛擬表、4 支明示索引、方案 C 十大分類種子與 16 個 `app_settings` 鍵用途說明）。 |
| `threads-schema-sql` | Threads 空間 SQLite 完整 DDL 與種子匯出 | SQLite (`app.db` Readonly Export) | `v3.5` (2027-01-02) | [`threads-schema.sql`](threads-schema.sql) | Threads 空間正式庫 `sqlite_master` 唯讀匯出可重放 DDL（8 張應用表、系統表、FTS5 虛擬表、4 支明示索引、八大分類種子與 14 個 `app_settings` 鍵用途說明）。 |

---

## 📌 設計與維護原則 (Core Principles)

1. **雙空間獨立、429 與排程隔離**：IG（每小時整點 `:00`）與 Threads（每小時半點 `:30`）維持獨立空間、獨立 `app.db` 與獨立 `429` 限速保護，任一平台撞限速即停、已抓先存、**僅手動恢復**、不自動重試。
2. **方案 A 分階段消化與終局單調性**：每個 60 分鐘 tick 只做一件事（429 no-op → 6 小時最新同步 → 回溯 → 內文補齊／理解 → 縮圖自動 10 張／tick）；`backfill_done = 1` 為終局單調狀態，任何後續寫入不可清除或重種 cursor。
3. **跨庫識別禁綁本地 ID 與分類分岔（D1＋方案 C）**：兩庫共用前八類固定英文 `slug`；IG 依資料分布新增「攝影／拍照」(`photography`) 與「好物／購物」(`goods-shopping`) 共 10 類，Threads 維持 8 類。跨空間與 LikeStash 推送一律以 `category_name`＋`category_slug` 對映，永不用本地 `category_id`。
4. **標籤治理與跨平台對齊（方案甲）**：採 canonical＋alias＋降級詞＋城市四後綴（景點／美食／咖啡廳／活動）＋唯一 AI 寫入關口准入（新詞出現於 3 則不同貼文才晉升 canonical）；手動標籤（`origin=user`）、手動鎖定分類（`category_custom=1`）與珍藏分類（`ig_collection`）永不被自動流程改動。
5. **一次抓取雙邊共用、三段狀態與隱私隔離**：代表縮圖壓縮為長邊 ≤ 1600px WebP/JPEG (q82) 存於空間靜態 Blob，不塞入 SQLite；LikeStash 推送採 `LEFT JOIN external_push_state`＋`COALESCE` 防漏推，公開面只見分類色卡、摘要與原文連結，縮圖與全文僅登入後載入，並將「文字待推／已抓未推縮圖／未抓縮圖」三段狀態分開回報。
6. **不刪庫、不改寫歷史快照、生產驗證**：任何改版與大整理須先備份 `app.db`、走 dry-run＋核准與冪等 action；規格中快照數字僅供參考，施工或回報前一律先唯讀重數。
