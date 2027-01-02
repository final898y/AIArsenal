-- ============================================================================
-- Threads 按愛心整理（threads-an-ai-xin-zheng-li）— schema.sql
-- 規格版號：v3.5
-- 匯出日期：2027-01-02（Asia/Taipei）
-- 來源：該空間實際生產資料庫 app.db 以唯讀（mode=ro）匯出 sqlite_master
--       的 DDL，欄位順序／型別／NOT NULL／DEFAULT／PK／UNIQUE 皆照實際，
--       不是照規格書重寫；與 server/src/schema.ts（Drizzle 定義）交叉核對。
--
-- 說明：
--   * 本檔只含結構 DDL 與 categories 種子資料，不含 items 等任何資料列，
--     不含任何密鑰、cursor 值或 app_settings 的值。
--   * 實際資料庫沒有任何 FOREIGN KEY、CHECK constraint、trigger 或 view；
--     表間關聯（items.category_id、item_contents.item_id、item_tags、
--     external_push_state.item_id）由應用層維護，勿自行補 FK 以免與生產
--     行為不一致（例如刪 item 時的清理順序由 action 控制）。
--   * PK／UNIQUE 的 sqlite_autoindex_* 由 SQLite 依 CREATE TABLE 內的約束
--     自動建立，不需也不可手建；本檔只列 4 個顯式索引。
--   * items_fts 為 FTS5 trigram 虛擬表，其 shadow 表（items_fts_data /
--     items_fts_idx / items_fts_content / items_fts_docsize /
--     items_fts_config）由 SQLite 在建立虛擬表時自動建立，不要手建。
--     FTS 內容由應用層維護（寫入 search_text 時同步、必要時 rebuild），
--     沒有 trigger 自動同步。
--   * sqlite_sequence 由 AUTOINCREMENT 自動建立，不列 DDL。
--   * __drizzle_migrations 與 hatch_refresh_status 為 runtime／Drizzle
--     系統表，列在最後供完整重現；從零重建時通常由 runtime 自行建立。
--   * 時間欄位慣例：*_at 整數欄位為 Unix epoch 毫秒（timestamp_ms）；
--     post_created_at／collected_sort_key 為文字（ISO +08:00 或遞減序號鍵，
--     見 items 註解）。
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ----------------------------------------------------------------------------
-- categories：固定 8 分類（Threads 維持 8 類；IG 已分岔為 10 類，勿混用）。
-- slug 為跨空間／LikeStash 推送的穩定識別（category_name + category_slug），
-- 不用本機數字 id；id 不重新編號。實際欄位順序 slug 在最後（migration 後加），
-- 與 IG 的物理欄位順序不同，查詢一律明列欄位名，勿依賴 SELECT * 位置。
-- ----------------------------------------------------------------------------

CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, color TEXT NOT NULL DEFAULT '#78716c', sort_order INTEGER NOT NULL DEFAULT 0, slug TEXT NOT NULL DEFAULT '');

-- ----------------------------------------------------------------------------
-- items：hot 表，只放列表／篩選需要的輕量欄位，長文在 item_contents。
--   media_id        Threads 貼文唯一識別（UNIQUE，去重鍵）。
--   media_type / media_count：media_count = 0 且 media_type = 'TEXT_ONLY'
--                   為純文字；有媒體時 media_count >= 1。Threads 無
--                   IG 專屬的 retry_count 欄位（刻意不存在）。
--   collected_sort_key / collection_precision：Threads 無精確按愛心時間；
--                   回溯列為遞減序號鍵（'sequence_estimated'），最新同步
--                   首次看到的列用觀察時間 ISO +08:00（'exact_observed'），
--                   排序在所有序號鍵之上。列表以 collected_sort_key DESC。
--   thumbnail_*（9 欄）：代表縮圖 metadata，與 IG 相同規格；圖片 bytes 存
--                   blobs，不進 SQLite。thumbnail_status ∈
--                   pending/done/missing/failed（應用層 enum，無 CHECK）；
--                   thumbnail_is_representative_only = 1 表示輪播／多圖只取
--                   代表圖。thumbnail_fetched_at 為 epoch 毫秒。
--   category_id     對應 categories.id，可為 NULL（未分類）；無 FK。
--   category_custom = 1 表示使用者手動鎖定分類，AI 重寫摘要／分類時不覆蓋。
--   status ∈ inbox/actionable/reference/archived（應用層 enum，無 CHECK）。
--   ai_status ∈ pending/basic_done/enriched_done/failed（應用層 enum）。
--   like_count / repost_count / quote_count：Threads 專屬計數。
--   thread_parts    串文（作者自回覆續篇）合併後的段數，預設 1。
--   thread_checked  = 1 表示已檢查／補齊作者自回覆續篇；消化佇列以
--                   thread_checked = 0 為待處理。
--   search_text     全文搜尋正規化文字，同步寫入 items_fts（trigram）；
--                   1–2 字查詢走 LIKE '%kw%' fallback。
--   imported_at / updated_at：epoch 毫秒；updated_at 同時是 LikeStash
--                   增量推送的 watermark 比對基準，推送簿記不碰它
--                   （見 external_push_state）。
-- ----------------------------------------------------------------------------

CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, media_id TEXT NOT NULL UNIQUE, author_username TEXT NOT NULL DEFAULT '', author_name TEXT NOT NULL DEFAULT '', author_id TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', post_type TEXT NOT NULL DEFAULT '', media_type TEXT NOT NULL DEFAULT 'TEXT_ONLY', media_count INTEGER NOT NULL DEFAULT 0, post_created_at TEXT NOT NULL DEFAULT '', collected_sort_key TEXT NOT NULL DEFAULT '', collection_precision TEXT NOT NULL DEFAULT 'sequence_estimated', thumbnail_status TEXT NOT NULL DEFAULT 'pending', thumbnail_blob_key TEXT, thumbnail_width INTEGER, thumbnail_height INTEGER, thumbnail_bytes INTEGER, thumbnail_content_type TEXT NOT NULL DEFAULT '', thumbnail_is_representative_only INTEGER NOT NULL DEFAULT 0, thumbnail_attempts INTEGER NOT NULL DEFAULT 0, thumbnail_fetched_at INTEGER, category_id INTEGER, category_custom INTEGER NOT NULL DEFAULT 0, summary TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'inbox', is_read INTEGER NOT NULL DEFAULT 0, is_starred INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', ai_status TEXT NOT NULL DEFAULT 'pending', last_reviewed_at INTEGER, like_count INTEGER NOT NULL DEFAULT 0, repost_count INTEGER NOT NULL DEFAULT 0, quote_count INTEGER NOT NULL DEFAULT 0, thread_parts INTEGER NOT NULL DEFAULT 1, thread_checked INTEGER NOT NULL DEFAULT 0, search_text TEXT NOT NULL DEFAULT '', imported_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);

-- ----------------------------------------------------------------------------
-- item_contents：與 items 1:1 的 cold 長文表（item_id = items.id，無 FK），
-- 列表不載入，展開單則時才讀；Markdown 匯出／外部推送才批次讀。
--   raw_text   合併作者自回覆續篇後的完整文字（Threads 專屬語意）。
--   root_text  原始主貼文字（未合併續篇）。
--   caption / media_summary / transcript / on_screen_text /
--   saved_collections：與 IG 對齊保留的欄位，Threads 多為空值／'[]'。
--   hashtags / mentions / on_screen_text / saved_collections /
--   extracted_urls / extracted_entities：JSON 陣列文字，預設 '[]'。
-- ----------------------------------------------------------------------------

CREATE TABLE item_contents (item_id INTEGER PRIMARY KEY, raw_text TEXT NOT NULL DEFAULT '', root_text TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '', hashtags TEXT NOT NULL DEFAULT '[]', mentions TEXT NOT NULL DEFAULT '[]', location_name TEXT NOT NULL DEFAULT '', media_summary TEXT NOT NULL DEFAULT '', transcript TEXT NOT NULL DEFAULT '', transcript_truncated INTEGER NOT NULL DEFAULT 0, on_screen_text TEXT NOT NULL DEFAULT '[]', saved_collections TEXT NOT NULL DEFAULT '[]', extracted_urls TEXT NOT NULL DEFAULT '[]', extracted_entities TEXT NOT NULL DEFAULT '[]');

-- ----------------------------------------------------------------------------
-- tags / item_tags：標籤詞彙與指派。tags.name UNIQUE；origin 預設 'ai'
-- （手動標籤為 'manual'，治理合併時保留）。canonical 化、alias 對照與
-- 降級清單不在本表，存於 app_settings（tag_aliases / tag_demoted，
-- 只列 key 名稱見檔尾，不輸出值）。
-- ----------------------------------------------------------------------------

CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, origin TEXT NOT NULL DEFAULT 'ai');

CREATE TABLE item_tags (item_id INTEGER NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY (item_id, tag_id));

-- ----------------------------------------------------------------------------
-- external_push_state：與 items 1:1 的 LikeStash 推送狀態（item_id =
-- items.id，無 FK），獨立成表是為了記錄推送時不 bump items.updated_at
-- （增量推送 watermark）。pushed_item_updated_at 記錄已推送版本的
-- items.updated_at；thumbnail_pushed_at 為縮圖已推送時間（epoch 毫秒）。
-- ----------------------------------------------------------------------------

CREATE TABLE external_push_state (item_id INTEGER PRIMARY KEY, pushed_item_updated_at INTEGER, thumbnail_pushed_at INTEGER, push_attempts INTEGER NOT NULL DEFAULT 0, last_push_error TEXT NOT NULL DEFAULT '');

-- ----------------------------------------------------------------------------
-- sync_cursors：每個來源一列（Threads 只有 'threads_liked'；IG 為
-- ig_liked / ig_saved）。next_cursor 為往舊翻頁的 cursor，值不進本檔。
-- backfill_done 為終局狀態：回溯走到清單末端（next_cursor 為空）後，
-- 後續最新同步／cursor 失效／錯誤／429 都不得清除它或重新種 cursor。
-- target_count 為 API 回報總數（僅作進度分母顯示，非終止條件）。
-- ----------------------------------------------------------------------------

CREATE TABLE sync_cursors (source_key TEXT PRIMARY KEY, current_month TEXT, next_cursor TEXT, month_seq INTEGER NOT NULL DEFAULT 0, backfill_status TEXT NOT NULL DEFAULT 'idle', backfill_done INTEGER NOT NULL DEFAULT 0, target_count INTEGER, last_latest_sync_at INTEGER, last_error TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL);

-- ----------------------------------------------------------------------------
-- app_settings：key/value 設定與簿記。以下只列 key 名稱與用途，不輸出值
-- （cursor、alias 表、進度日誌等實際值不進 schema）：
--   schema_version             應用層 schema 版本標記。
--   fts_rebuild_pending        '1' 表示下次啟動需重建 items_fts。
--   auto_archive_before_days   自動封存天數門檻（程式有讀寫；匯出時無此列，
--                              缺列即用預設，自動封存維持關閉）。
--   auto_archive_action        自動封存動作設定。
--   backfill_cooldown_until    回溯冷卻截止（429 後手動恢復相關）。
--   last_thread_enrich_at      上一輪串文補齊批次時間（epoch 毫秒文字）。
--   last_thumbnail_batch_at    上一輪縮圖批次時間（epoch 毫秒文字）。
--   sync_progress_log          同步進度日誌（JSON，保留最近 20 筆）。
--   digestion_progress_log     消化批次日誌（JSON，最近 20 筆：階段／批次
--                              大小／成功／missing／失敗），狀態卡來源。
--   digestion_batch_pending    消化批次待處理標記。
--   category_rewritten_by_enrich 補齊後分類被重寫的累計簿記（v3.4 起）。
--   saved_filters              使用者儲存的篩選組合（JSON，最多 20 組；
--                              程式有讀寫，匯出時無此列）。
--   tag_aliases                標籤變體→canonical 對照（JSON object）。
--   tag_demoted                降級丟棄的標籤清單（JSON array）。
-- 匯出當下實際存在的 key：auto_archive_action, backfill_cooldown_until, category_rewritten_by_enrich, digestion_batch_pending, digestion_progress_log, fts_rebuild_pending, last_thread_enrich_at, last_thumbnail_batch_at, schema_version, sync_progress_log, tag_aliases, tag_demoted。
-- ----------------------------------------------------------------------------

CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');

-- ----------------------------------------------------------------------------
-- FTS5 全文索引：trigram tokenizer，索引 items.search_text。
-- shadow 表（items_fts_data / items_fts_idx / items_fts_content /
-- items_fts_docsize / items_fts_config）由 SQLite 自動建立，不要手建。
-- rowid 對應 items.id，由應用層寫入與維護，無 trigger 同步。
-- ----------------------------------------------------------------------------

CREATE VIRTUAL TABLE items_fts USING fts5(search_text, tokenize='trigram');

-- ----------------------------------------------------------------------------
-- 顯式索引（共 4 個）。PK／UNIQUE 的 sqlite_autoindex_*（app_settings、
-- categories.name、hatch_refresh_status、item_tags、items.media_id、
-- sync_cursors、tags.name、__drizzle_migrations）由約束自動建立，不列。
-- ----------------------------------------------------------------------------

CREATE UNIQUE INDEX categories_slug_idx ON categories (slug);

CREATE INDEX items_category_id_idx ON items (category_id);

CREATE INDEX items_collected_sort_key_idx ON items (collected_sort_key DESC);

CREATE INDEX items_status_idx ON items (status);

-- ----------------------------------------------------------------------------
-- 系統表（runtime／Drizzle 建立，非應用邏輯表；從零重建時通常由 runtime
-- 自行建立，列出僅供與生產資料庫完整對照）。
-- ----------------------------------------------------------------------------

CREATE TABLE "__drizzle_migrations" (
			id SERIAL PRIMARY KEY,
			hash text NOT NULL,
			created_at numeric
		);

CREATE TABLE hatch_refresh_status (
      key TEXT PRIMARY KEY NOT NULL, as_of TEXT, attempted_at TEXT, running_until TEXT, error TEXT, task_id TEXT);

-- ----------------------------------------------------------------------------
-- categories 種子資料：目前固定 8 分類的實際值（id／name／color／
-- sort_order／slug）。id 明確寫入以與生產一致（推送不用 id 識別，但
-- items.category_id 參照它）。
-- ----------------------------------------------------------------------------

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (1, 'AI／Agent／開發工具', '#7c3aed', 0, 'ai-agent-devtools');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (2, '語言學習', '#0d9488', 1, 'language-learning');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (3, 'Karina／aespa', '#e11d48', 2, 'karina-aespa');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (4, '健身運動', '#65a30d', 3, 'fitness-sports');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (5, '髮型／造型', '#c026d3', 4, 'hairstyle-fashion');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (6, '台北活動／美食／旅遊', '#d97706', 5, 'taipei-food-travel');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (7, '金融與其他學習', '#0284c7', 6, 'finance-learning');

INSERT INTO categories (id, name, color, sort_order, slug) VALUES (8, '娛樂／生活／其他', '#78716c', 7, 'life-entertainment');
