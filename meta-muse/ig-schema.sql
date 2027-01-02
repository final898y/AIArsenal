-- =====================================================================
-- IG 按愛心整理 空間 schema.sql
-- 空間: ig-an-ai-xin-zheng-li（IG liked/saved 收藏整理）
-- 規格版號: v2.7
-- 匯出日期: 2027-01-02（台北時間）
-- 來源: 該空間實際生產資料庫 app.db 唯讀匯出，DDL 逐字取自
--       sqlite_master.sql（欄位順序/型別/NOT NULL/DEFAULT/PK/UNIQUE
--       皆為實際值，部分欄位為歷次 migration 以 ALTER TABLE 追加，
--       故排在表尾，屬正常現象，不要自行重排）。
--
-- 說明:
-- * 本檔只含 schema 與 categories 種子，不含 items 等資料列、
--   不含 app_settings 的任何值、不含 cursor、不含密鑰。
-- * 實際生產庫沒有任何 FOREIGN KEY 約束，也沒有觸發器（trigger）；
--   表間關聯（items.category_id→categories.id、
--   item_contents.item_id→items.id、item_tags→items/tags、
--   external_push_state.item_id→items.id、items_fts.rowid=items.id）
--   全由應用程式維護。照本檔重建時不要自行補 FK，否則與生產不一致。
-- * 未納入的系統表（非應用 schema，重建時由框架/ SQLite 自行產生）:
--   __drizzle_migrations（migration 紀錄）、hatch_refresh_status
--   （空間刷新狀態）、sqlite_sequence（AUTOINCREMENT 內部表），
--   以及 items_fts 的 FTS5 shadow 表（見下方虛擬表註解）。
-- * 套用方式: sqlite3 new.db < ig-organizer-schema.sql
-- =====================================================================

PRAGMA foreign_keys = ON;


-- categories: 固定分類（IG 10 類，含 2027-01-02 方案 C 新增的攝影／拍照、好物／購物）。slug 為跨系統對照鍵，唯一索引見下方。
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#78716c',
  sort_order INTEGER NOT NULL DEFAULT 0
, slug TEXT NOT NULL DEFAULT '');


-- items: 貼文主表（hot 表）：清單/篩選/狀態/縮圖中繼資料。media_id 為 IG 媒體唯一鍵。category_id 邏輯指向 categories.id（無 FK 約束，見檔頭）。縮圖本體存 blob 檔案，thumbnail_blob_key 只存鍵。
CREATE TABLE items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  media_id TEXT NOT NULL UNIQUE,
  author_username TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  post_type TEXT NOT NULL DEFAULT '',
  media_type TEXT NOT NULL DEFAULT '',
  post_created_at TEXT NOT NULL DEFAULT '',
  source_liked INTEGER NOT NULL DEFAULT 0,
  source_saved INTEGER NOT NULL DEFAULT 0,
  liked_month TEXT,
  saved_month TEXT,
  collected_sort_key TEXT NOT NULL DEFAULT '',
  collection_precision TEXT NOT NULL DEFAULT 'month_estimated',
  category_id INTEGER,
  category_custom INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'inbox',
  is_read INTEGER NOT NULL DEFAULT 0,
  is_starred INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  understanding_status TEXT NOT NULL DEFAULT 'pending',
  ai_status TEXT NOT NULL DEFAULT 'pending',
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at INTEGER,
  search_text TEXT NOT NULL DEFAULT '',
  imported_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
, thumbnail_status TEXT NOT NULL DEFAULT 'pending', thumbnail_blob_key TEXT, thumbnail_width INTEGER, thumbnail_height INTEGER, thumbnail_bytes INTEGER, thumbnail_content_type TEXT NOT NULL DEFAULT '', thumbnail_is_representative_only INTEGER NOT NULL DEFAULT 0, thumbnail_attempts INTEGER NOT NULL DEFAULT 0, thumbnail_fetched_at INTEGER, media_count INTEGER NOT NULL DEFAULT 1);


-- item_contents: 貼文內容表（cold 表）：caption/標籤/提及/媒體理解產出，與 items 一對一，item_id 邏輯指向 items.id。JSON 欄位（hashtags/mentions/on_screen_text/extracted_urls/extracted_entities/saved_collections）存 JSON 字串。
CREATE TABLE item_contents (
  item_id INTEGER PRIMARY KEY,
  caption TEXT NOT NULL DEFAULT '',
  hashtags TEXT NOT NULL DEFAULT '[]',
  mentions TEXT NOT NULL DEFAULT '[]',
  location_name TEXT NOT NULL DEFAULT '',
  media_summary TEXT NOT NULL DEFAULT '',
  transcript TEXT NOT NULL DEFAULT '',
  transcript_truncated INTEGER NOT NULL DEFAULT 0,
  on_screen_text TEXT NOT NULL DEFAULT '[]',
  extracted_urls TEXT NOT NULL DEFAULT '[]',
  extracted_entities TEXT NOT NULL DEFAULT '[]'
, saved_collections TEXT NOT NULL DEFAULT '[]');


-- tags: 標籤字典：name 唯一，origin 區分 ai 生成與手動（manual）。
CREATE TABLE tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  origin TEXT NOT NULL DEFAULT 'ai'
);


-- item_tags: 貼文↔標籤多對多關聯，複合主鍵 (item_id, tag_id)，邏輯指向 items.id / tags.id。
CREATE TABLE item_tags (
  item_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (item_id, tag_id)
);


-- sync_cursors: 收集回溯狀態：每來源一列（source_key，如 liked/saved 月窗），含目前月份、next_cursor、回溯狀態。cursor 值屬運行狀態，不在 schema 內。
CREATE TABLE sync_cursors (
  source_key TEXT PRIMARY KEY,
  current_month TEXT,
  next_cursor TEXT,
  month_seq INTEGER NOT NULL DEFAULT 0,
  backfill_status TEXT NOT NULL DEFAULT 'idle',
  backfill_done INTEGER NOT NULL DEFAULT 0,
  target_count INTEGER,
  last_latest_sync_at INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);


-- app_settings: 鍵值設定表：key 主鍵，value 存字串/JSON。現有 key 清單與用途見下方註解；值（含 alias 大表、備份快照）不匯出。
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);


-- external_push_state: LikeStash 外推水位：每貼文一列，item_id 邏輯指向 items.id；pushed_item_updated_at 為已推文字版本水位，thumbnail_pushed_at 為縮圖已推時間。
CREATE TABLE external_push_state (
  item_id INTEGER PRIMARY KEY,
  pushed_item_updated_at INTEGER,
  thumbnail_pushed_at INTEGER,
  push_attempts INTEGER NOT NULL DEFAULT 0,
  last_push_error TEXT NOT NULL DEFAULT ''
);


-- items_fts: 全文搜尋虛擬表（FTS5 trigram tokenizer，支援中日文子字串搜尋；
-- 查詢 >=3 字走 MATCH，1-2 字由應用程式 fallback 到 LIKE）。
-- rowid = items.id，search_text 為 items.search_text 的鏡像，由應用程式同步維護。
-- 注意: items_fts_config / items_fts_content / items_fts_data /
-- items_fts_docsize / items_fts_idx 五張 shadow 表由 SQLite 在建立虛擬表時
-- 自動產生，不要手動 CREATE，也不要從舊庫複製。

CREATE VIRTUAL TABLE items_fts USING fts5(search_text, tokenize='trigram');


-- 索引（UNIQUE 約束產生的 sqlite_autoindex_* 為 SQLite 自動建立，不在此列）
CREATE UNIQUE INDEX categories_slug_unique ON categories (slug);
CREATE INDEX items_category_id_idx ON items (category_id);
CREATE INDEX items_collected_sort_key_idx ON items (collected_sort_key DESC);
CREATE INDEX items_status_idx ON items (status);

-- 觸發器: 無（實際生產庫 sqlite_master 中 trigger 數為 0）。


-- =====================================================================
-- categories 種子（目前實際 10 分類，id 照生產值保留，含非連續 id；
-- sort_order 為 UI 顯示順序）
-- =====================================================================
INSERT INTO categories (id, name, color, sort_order, slug) VALUES
  (1, 'AI／Agent／開發工具', '#7c3aed', 0, 'ai-agent-devtools'),
  (2, '語言學習', '#0d9488', 1, 'language-learning'),
  (3, 'Karina／aespa', '#e11d48', 2, 'karina-aespa'),
  (7, '健身運動', '#65a30d', 3, 'fitness-sports'),
  (8, '髮型／造型', '#c026d3', 4, 'hairstyle-fashion'),
  (4, '台北活動／美食／旅遊', '#d97706', 5, 'taipei-food-travel'),
  (5, '金融與其他學習', '#0284c7', 6, 'finance-learning'),
  (9, '攝影／拍照', '#4f46e5', 7, 'photography'),
  (10, '好物／購物', '#ea580c', 8, 'goods-shopping'),
  (6, '娛樂／生活／其他', '#78716c', 9, 'life-entertainment');


-- =====================================================================
-- app_settings 現有 key 清單與用途（只列名稱與用途，值一律不匯出；
-- 重建新庫時此表為空，key 由程式首次執行時自行建立）
-- =====================================================================
--   daily_review: 每日回顧快取（JSON：日期 + 挑選的 item ids）
--   fts_rebuild_required: FTS5 索引需重建旗標（'1'/'0'）
--   last_collection_sync_at: 最近一次收藏（liked/saved）同步時間（epoch ms 字串）
--   last_digest_run: 最近一輪消化（媒體理解/縮圖）執行紀錄 JSON，供消化狀態卡顯示
--   last_tick: 最近一輪排程 tick 紀錄 JSON，供消化狀態卡顯示
--   other_split_backup_v26: v2.6 方案 C 拆分前的原分類備份快照（可逐項還原；值不匯出）
--   other_split_scheme_c_v26: v2.6 方案 C 套用紀錄/冪等標記 JSON
--   search_text_rebuild_required: items.search_text 需重建旗標（重建後連動設定 fts_rebuild_required）
--   sync_turn: 已停用的舊同步輪替旗標；現行程式不再讀寫，僅歷史殘留列
--   tag_aliases: 標籤 alias 對照表 JSON（變體詞 → canonical；大表，值不匯出）
--   tag_canonical_extra: 額外 canonical 標籤白名單 JSON（晉升的新主題標籤）
--   tag_demoted: 降級丟棄的低價值標籤清單 JSON
--   tag_governance_backup_v25: v2.5 標籤治理套用前的備份快照（值不匯出）
--   tag_governance_v25: v2.5 標籤治理套用紀錄/冪等標記 JSON
--   thumbnail_batch_progress: 縮圖批次進行中進度 JSON（批次結束後清空）
--   understanding_batch_progress: 媒體理解批次進行中進度 JSON（批次結束後清空）
