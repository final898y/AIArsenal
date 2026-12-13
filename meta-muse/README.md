# 🌌 Meta Muse 實作空間規格庫 (Meta Muse Spaces)

> 本目錄收錄由 **Meta Muse** 產出並完成**雙空間資料庫正規化統一重構**之個人空間 (Space) 設計規格、唯讀匯出 SQLite Schema DDL 與對帳報告。由於 Instagram 與 Threads 官方均不提供個人收藏讀取 API 且禁止外部爬蟲，上游由 Meta Muse 內建唯讀工具（`instagram-cli`、`threads-cli`、`hatch-zeitgeist`）抓取並維護本地正規化資料庫，並內建外部推送佇列介面供獨立網站專案串接。

---

## 📑 空間規格與架構文件索引 (Specifications & Schema Index)

| 識別碼 / 空間 Slug | 文件名稱 | 對應平台 / 技術棧 | 版本 | 檔案路徑 | 說明 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ig-an-ai-xin-zheng-li` | IG 按愛心／珍藏整理空間規格 | Instagram (`instagram-cli`) | `v2.1` | [`ig-liked-space-design.md`](ig-liked-space-design.md) | 統一 7 表（8 應用表＋FTS5）正規化架構、八大分類與固定 `slug`、冷熱分離懶載入 (`getItemContent`)、備援代表縮圖分批補齊與 `LEFT JOIN` 防漏推外部推送佇列。 |
| `threads-an-ai-xin-zheng-li` | Threads 按愛心整理空間規格 | Threads (`threads-cli`) | `v3.1` | [`threads-liked-space-spec.md`](threads-liked-space-spec.md) | 1,521+ 則無損遷移至統一 7 表正規化架構、作者串文自動合併、八大分類 `slug`、FTS5 落盤混合搜尋、純文字本地預篩聰明補圖管線與外部推送 Actions 對齊。 |
| `db-schema-crosscheck` | IG／Threads SQLite Schema 與規格對帳報告 | SQLite Readonly Audit (`D1–D11`) | `2026-12-13` | [`db-schema-crosscheck.md`](db-schema-crosscheck.md) | 雙空間收尾對齊後針對物理表、欄位型別／預設值、索引、FTS5 落盤與媒體語意聚合（零違規）之完整唯讀查核報告。 |
| `ig-schema-sql` | IG 空間 SQLite 完整 DDL 匯出 | SQLite (`app.db` Readonly Export) | `v2.1` | [`ig-schema.sql`](ig-schema.sql) | IG 空間正式庫 `sqlite_master` 唯讀匯出 DDL（含 8 張應用表、FTS5 虛擬表與影子表、4 支明示索引）。 |
| `threads-schema-sql` | Threads 空間 SQLite 完整 DDL 匯出 | SQLite (`app.db` Readonly Export) | `v3.1` | [`threads-schema.sql`](threads-schema.sql) | Threads 空間正式庫 `sqlite_master` 唯讀匯出 DDL（含 8 張應用表、FTS5 虛擬表與影子表、4 支明示索引）。 |

---

## 📌 設計與維護原則

1. **雙空間獨立排程、底層模型統一**：IG 與 Threads 各自維持獨立空間、獨立 `app.db` 與獨立 `429` 限速暫停保護，但共用同一套正規化表結構、Action 簽名與分類 `slug`。
2. **跨庫識別禁綁本地數字 ID（D1 定案）**：兩庫 `categories.id`（4～8）因歷史演進順序不同而不重排，所有跨空間與外部網站推送一律以 `category_slug`（搭配 `category_name`）對映。
3. **一次抓取、雙邊共用與版權隔離**：代表縮圖壓縮為長邊 ≤ 1600px WebP/JPEG (q82) 存於空間靜態 Blob 與共用目錄，不塞入 SQLite；推送至外部網站後存於私有 GCS Bucket，未登入公開訪客僅見分類色卡與 AI 摘要，本人登入後才載入私有縮圖與完整原文／逐字稿。
