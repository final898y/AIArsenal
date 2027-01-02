# IG 與 Threads 空間完整設計說明書

> **用途**：讓一個完全空白、沒有任何先前記憶的 AI Muse，只讀本文件就能從零完整重建「IG 按愛心整理」與「Threads 按愛心整理」兩個空間，並正確維運、改善、排錯，不需要再向使用者追問設計決策。凡本文件寫死的決策（速率、批次、分類、終止條件、429 處理）都是使用者已核准的定案，重建時照做；要改動任何一項，先取得使用者明確同意。
>
> **版本基準**：IG 空間規格 v2.7、Threads 空間規格 v3.5（2027-01-02，Asia/Taipei）。現況數字皆為 2027-01-02 台北時間的快照，會隨排程變動；施工或回報前一律先唯讀重數，不可拿本文件數字當現況。
>
> **已知規格落差（先講清楚）**：Threads 規格檔版號由 v3.3 直接跳到 v3.5，缺 v3.4「四項改善」的規格紀錄；程式實際有 v3.4（消化狀態卡、分類稽核、多標籤 AND＋組合篩選＋常用篩選）。本說明書第 5、7、8 章已補齊 v3.4 內容，視為正式規格。IG 規格檔為 v2.7，紀錄完整。
>
> **機密原則**：本文件不含任何密碼、API key、token 值。所有密鑰只寫存放方式與取得流程（見第 2 章）。任何情況下不可請使用者把密鑰貼進聊天室。

## 目錄

1. 總覽
2. 前置條件：帳號、connector、密鑰、權限
3. 資料庫完整設計
4. 收集流程
5. 消化佇列與方案 A（速率與排程節奏）
6. 縮圖管線
7. 分類與標籤治理
8. UI 介面完整規格
9. 搜尋
10. LikeStash 串連
11. 排程與維運
12. 已知問題與坑全集
13. 從零重建步驟與驗收
14. 附錄：action 總表、canonical 清單取得方式、術語、版本歷史

---

## 1. 總覽

### 1.1 兩個空間是什麼

使用者在 Instagram 與 Threads 上按愛心（Threads 只有愛心；IG 另有珍藏）收藏了大量貼文，平台本身無法依主題整理、搜尋內文、標記處理狀態。兩個空間把收藏貼文收進使用者自己的資料庫，由 AI 分類、寫摘要、打標籤、補齊內文（IG 媒體理解、Threads 作者串文），再提供清單／卡片牆、篩選、搜尋、批次操作、每日回顧與 Markdown 匯出。收錄內容另同步到使用者自建網站 LikeStash 供跨裝置瀏覽（第 10 章）。

| 項目 | IG 按愛心整理 | Threads 按愛心整理 |
|---|---|---|
| slug | `ig-an-ai-xin-zheng-li` | `threads-an-ai-xin-zheng-li` |
| 來源 | 按愛心＋珍藏，雙來源去重 | 按愛心，單來源 |
| 收錄範圍 | 收藏時間 ≥ 2026-01-01（以按愛心／珍藏時間為準，非發文時間），之後持續增量 | 全部歷史愛心（全量回溯），之後持續增量 |
| 現況（2027-01-02） | 603 則（愛心 589＋珍藏 15，1 則雙來源） | 1,581 則／平台回報 totalCount 1,718 |
| 分類數 | 10（8 共用＋2 IG 專屬） | 8 |
| 使用中標籤 | 82 | 66 |
| 內文補齊 | 媒體理解（逐字稿／畫面文字／敘事摘要） | 作者自回覆串文合併 |
| 縮圖現況 | 完成 345／待抓 258 | 完成 38／待抓約 1,236／找不到圖 307 |
| tick 時間 | 每小時整點（:00） | 每小時半點（:30） |

### 1.2 為什麼兩個空間分開、不合併

使用者 2026-12-13 定案分開，理由寫死如下，重建時不可自行合併：

- **429 隔離**：兩平台限速互相獨立；一邊撞限速暫停，另一邊照常運作。若合併成一個空間與一條排程，一邊的暫停狀態容易污染另一邊的決策邏輯。
- **排程隔離**：兩邊 tick 錯開整點／半點，避免同一分鐘兩邊同時發請求、同時跑背景任務。
- **資料形狀不同**：IG 是雙來源、月窗回溯、媒體理解、珍藏分類；Threads 是單來源、cursor 全量回溯、串文合併、大量純文字。共用的是 schema 骨架（第 3 章），不是收集邏輯。
- **分類分布不同**：Threads 以 AI／開發工具為主（858 則，54.3%），IG 以生活／旅遊／健身／髮型為主。分類表因此分岔（IG 10 類、Threads 8 類，見 3.6），不可把一邊的分類假設套到另一邊。

### 1.3 系統全圖

```text
使用者（瀏覽、篩選、標記、手動恢復、核准改善）
   │
   ├─ IG 空間（React client + server actions + SQLite app.db + blobs 縮圖）
   │     ▲ 背景任務（agent 跑 instagram-cli，結果經 saveSyncResult 回寫）
   │     ▲ 排程 ig-collection-sync-30m（每 60 分，整點）呼叫 syncTick
   ├─ Threads 空間（同上結構）
   │     ▲ 背景任務（agent 跑 threads-cli，結果經 saveLikedPosts 等回寫）
   │     ▲ 排程 threads-liked-backfill-30m（每 60 分，半點）呼叫 backfillTick
   │
   ├─ Connector：Instagram（instagram-cli）、Threads（threads-cli）
   │     帳號皆為 @final898y，已連結；只有使用者的 agent 能讀
   ├─ 縮圖備援查詢：hatch-zeitgeist --raw --post-url（逐則，見第 6 章）
   │
   └─ LikeStash 網站（likestash.final898y.com）
         ▲ 排程 likestash-sync（每 6 小時）跑 likestash_sync.py sync 60
         │   讀兩空間 push 佇列 → POST import／thumbnail → 回寫 watermark
         └─ 公開訪客只見分類色卡＋摘要＋原文連結；登入後才見縮圖與全文
```

關鍵架構事實：**空間 server 本身不能直接呼叫 IG／Threads**。收集一律由 server action 啟動「背景任務」（startBackgroundRefresh），把精確的工作指示交給 agent；agent 用 connector CLI 抓一單位工作（例如一頁 50 則），做分類／摘要／標籤，再呼叫 save 類 action 把結果寫回資料庫。UI 與排程只負責觸發與呈現，不直接碰平台 API。

### 1.4 共用與差異對照（重建時的對齊基準）

兩空間共用同一套正規化 schema 骨架（2026-12-13 雙空間對齊定案，代號 D1–D11），差異只在平台專屬欄位與收集邏輯：

| 面向 | 共用（兩邊必須一致） | 差異（刻意不同，不可強行統一） |
|---|---|---|
| 資料表 | categories／items／item_contents／tags／item_tags／external_push_state／sync_cursors／app_settings＋FTS5 虛擬表 | — |
| 分類識別 | slug 為跨庫穩定識別，UNIQUE；對外推送用 name＋slug，永不用本機數字 id；id 不重編 | IG 10 類、Threads 8 類 |
| 媒體語意 | media_count=0 且 media_type='TEXT_ONLY' ＝純文字；有媒體必 ≥1 | IG 永遠 ≥1；Threads 大量純文字 |
| 縮圖 | 九個 metadata 欄位完全相同；bytes 存 blob 不入 SQLite | Threads 純文字無連結者本地預標 missing，不發查詢 |
| 搜尋 | FTS5 trigram（≥3 字）＋LIKE（1–2 字）混合 | — |
| 推送 | listExternalPushQueue／recordExternalPush／thumbnailManifest 同簽名；LEFT JOIN＋COALESCE 防漏推 | — |
| 專屬欄位 | — | retry_count、understanding_status、source_liked/saved、liked_month/saved_month 為 IG 專屬；author_id、thread_checked 等串文欄位為 Threads 專屬。Threads 不可加 retry_count |
| 欄位物理順序 | 所有共用／推送查詢明列欄位名，永不依賴 SELECT * 位置 | 兩庫 items 欄位順序不同且不重建對齊 |
| 收藏時間 | 平台皆不給精確收藏時間；最新同步首次見到者記 exact_observed | IG 回溯列用月份推估（month_estimated）；Threads 回溯列用遞減序號（sequence_estimated） |
| 速率 | 60 分鐘 tick、一次一件事、429 手動恢復 | 整點 vs 半點；消化佇列內容不同 |

### 1.5 不可違反的總原則

1. **不刪資料庫、不向平台 API 重抓已收錄內容、不丟 cursor**。任何改版先備份（第 11 章）。
2. **使用者狀態永不被自動流程覆寫**：已讀、星號、狀態、備註、手動鎖定分類、手動標籤，同步與 AI 重寫一律不碰。
3. **429 立即停、手動恢復、不自動重試、不反覆催促使用者恢復**（5.4）。
4. **速率是使用者決策**：批次大小與 tick 頻率寫死在第 5 章；不可自行加速，即使佇列很長。2027-01-02 使用者再次確認「縮圖維持現速」。
5. **完成宣稱必須生產驗證**：打開空間有資料、篩選抽測數字正確、排程 enabled 且 last run 正常，才可說完成（第 13 章）。歷史上出現過「空間是空的就交付」「全文缺串文續篇」的教訓（12.11）。
6. **規格與實作同步**：每次改版把變更與驗證結果寫回規格檔並升版號，不改寫歷史段落。
7. **收錄全文只留在使用者自己的空間與 LikeStash 登入區**，不可公開散布。

---

## 2. 前置條件：帳號、connector、密鑰、權限

### 2.1 帳號連結

- Instagram 與 Threads 帳號皆為 **@final898y**，已連結至 Muse，connector 可讀按愛心／珍藏清單。重建前先驗證連結：跑 connector 的 accounts 查詢，確認回傳該帳號與其 id（IG 用 `user_fbid`、Threads 用 `id`，背景任務指示中即以此取得，見第 4 章）。
- 若未連結：請使用者走官方連結流程完成授權後再施工；不可用密碼登入、不可請使用者提供帳密或 cookie。

### 2.2 Connector 能力與限制（實測結論，2026-12-13 起）

**Instagram（`/opt/hatch/bin/instagram-cli`）**

- `recently-liked-posts`、`saved-posts`：可依 `--since/--until` 日期窗查詢，**日期篩的是收藏（按愛心／珍藏）時間，不是發文時間**——這是 IG 能精確切 2026-01-01 下限的前提。`--limit` 分頁、`--after <end_cursor>` 續頁，回傳 `total_count`、`has_next_page`、`end_cursor`。
- 每列含 media_id、permalink、作者、caption、發文時間、post_type、hashtags、location，以及內嵌的 `unified_media.understanding`（core_insight／narrative）。**不含精確收藏時間**（只有靠查詢窗推知月份）、**不含封面縮圖**（media_thumbnail_url 恆為 null，單則詳情亦然，只有作者頭像）。
- `media-understanding --media-ids <逗號清單>`：批次補逐字稿／畫面文字／敘事摘要。抽樣覆蓋率約逐字稿 8/10、畫面文字 9/10、敘事 9/10；無內容者標 empty，不可無限重試。
- `saved-collections`：珍藏分類清單；逐分類以 `saved-posts --collection-id` 分頁取成員，只用來標記已收錄貼文的所屬分類，不從分類額外收錄新貼文，且**不回寫 IG 珍藏分類**（使用者定案）。
- 限速：連續多種請求疊加會回 429（實測 2026-12-29、12-30 兩次）。額度窗口大小未知、未證實，不可假設「等 X 小時就安全」。

**Threads（`/opt/hatch/bin/threads-cli`）**

- `liked-media --first 50 [--after <cursor>]`：全量愛心清單分頁，回傳 total_count、has_next_page、end_cursor。**無日期篩選、無精確收藏時間、無圖片欄位**。
- `fetch-post-comments --post-ids <最多 10 個> --sort-order asc --limit 50 [--author-id <...>]`：取回覆，用於合併作者自回覆續篇（4.5）。批次內每則都有已知 author user_id 時才加 `--author-id`，否則省略。
- total_count 可能大於實際可抓清單（已刪除／不可見的愛心仍計數，推測、未證實）：實測收錄 1,581／totalCount 1,718，差 137。**收錄數小於 totalCount 不代表回溯未完成**（4.3）。
- 限速同樣回 429，處理規則與 IG 相同。

**縮圖備援查詢（兩平台共用）**：`hatch-zeitgeist --raw --post-url <貼文 URL>` 回傳一張代表縮圖 URL（簽名 CDN，約 4–5 天過期）。細節見第 6 章。

### 2.3 密鑰存放原則

- LikeStash API 認證為單一 Bearer key，存於 Muse 安全密鑰儲存（Secure Vault／connector 註冊），helper 以 surrogate 機制在送往註冊 host 時才換成真值。**key 值永不寫入文件、程式、指令參數、環境變數、log 或聊天室**；不可請使用者貼 key。歷史上曾有試行 key 貼在聊天室，使用者已於 2026-12-16 輪替作廢，該事件已結案、不可重開。
- IG／Threads 存取走已連結帳號的 connector，空間與資料庫不存任何平台憑證。
- 認證請求關閉 redirect；401／403 先檢查請求是否正確帶憑證、host 是否註冊，確認無誤仍被拒才走重新連結流程。

### 2.4 權限模型

- 空間資料（app.db、blobs）只供該空間的 server actions 與使用者本人存取；背景任務只能透過 save 類 action 回寫，不直接改資料庫檔案。
- 維運查核一律唯讀（SQLite `mode=ro` 或 getState）；要改資料先備份、走冪等 action 或受控腳本，並保留還原對照（第 11 章）。
- LikeStash 公開面只露分類色卡、摘要、原文連結；縮圖與全文僅登入後載入（第 10 章）。

---

## 3. 資料庫完整設計

兩空間各有一個 SQLite 資料庫 `app.db`（位於各自空間目錄，見 13.2），schema 以 Drizzle 定義、migration 在 `drizzle/` 目錄。以下為現行定案 schema；型別以 SQLite 計，時間欄位除註明外為 timestamp_ms（毫秒整數）。

### 3.1 關聯總覽與 hot/cold 分離

```text
categories 1 ──< items >── item_tags ──< tags
                  │ 1:1
                  ├── item_contents        （冷：長文）
                  └── external_push_state  （推送 watermark）
sync_cursors（每來源一列）   app_settings（key-value）
items_fts（FTS5 trigram 虛擬表，索引 items.search_text）
```

**hot/cold 分離理由**：清單頁需要一次載入全部收藏的輕量欄位（getState 回傳全部熱列）；caption、逐字稿、串文全文等長文若混在主表，清單查詢與傳輸都會被拖垮，且搜尋索引維護成本高。故 items 只放識別、作者、排序、分類、狀態、縮圖 metadata、摘要；長文放 1:1 的 item_contents，展開詳情時以 getItemContent 懶載入；只有 Markdown 匯出與 LikeStash 推送在 server 端批次 join 冷表。

### 3.2 `categories` 主分類

| 欄位 | 型別 | 約束／預設 | 語意 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 本機識別；兩庫不對齊、不重編、永不對外 |
| name | TEXT | NOT NULL UNIQUE | 顯示名（如「AI／Agent／開發工具」） |
| slug | TEXT | NOT NULL DEFAULT ''，UNIQUE index | 跨庫穩定識別；種子分類 slug 固定（3.6），自訂分類自動產生 |
| color | TEXT | NOT NULL DEFAULT '#78716c' | 分類色（色卡、佔位卡、LikeStash 公開色卡） |
| sort_order | INTEGER | NOT NULL DEFAULT 0 | UI 排序 |

### 3.3 `items` 收藏主表（熱資料）

共用欄位（兩邊皆有，語意相同）：

| 欄位 | 型別／預設 | 語意 |
|---|---|---|
| id | INTEGER PK | 本機列 id |
| media_id | TEXT NOT NULL UNIQUE | 平台貼文 id，去重鍵 |
| author_username／author_name | TEXT NOT NULL DEFAULT '' | 作者 |
| url | TEXT NOT NULL DEFAULT '' | 原文連結 |
| post_type | TEXT NOT NULL DEFAULT '' | 平台貼文型別（如 reel） |
| media_type／media_count | TEXT／INTEGER | 見 3.5 媒體語意 |
| post_created_at | TEXT NOT NULL DEFAULT '' | 發文時間，ISO 8601（Threads 為 `YYYY-MM-DDTHH:mm:ss+08:00`） |
| collected_sort_key | TEXT NOT NULL DEFAULT '' | 唯一收藏排序鍵，見 3.4 |
| collection_precision | TEXT enum | 收藏時間精度，見 3.4 |
| category_id | INTEGER NULL | FK→categories.id；NULL 視為預設分類「娛樂／生活／其他」呈現 |
| category_custom | INTEGER NOT NULL DEFAULT 0 | 1＝使用者手動鎖定分類，AI 永不覆寫 |
| summary | TEXT NOT NULL DEFAULT '' | AI 摘要（清單顯示） |
| status | TEXT enum DEFAULT 'inbox' | inbox 待看／actionable 待實作／reference 永久參考／archived 封存 |
| is_read／is_starred | INTEGER NOT NULL DEFAULT 0 | 已讀／星號 |
| note | TEXT NOT NULL DEFAULT '' | 使用者備註（UI 上限 1,000 字） |
| ai_status | TEXT enum DEFAULT 'pending' | pending／basic_done／enriched_done／failed |
| last_reviewed_at | timestamp_ms NULL | 每日回顧檢視時間（14 天冷卻） |
| thumbnail_* 九欄位 | 見 3.7 | 代表縮圖 metadata |
| search_text | TEXT NOT NULL DEFAULT '' | 正規化搜尋文字，FTS 索引來源（第 9 章） |
| imported_at／updated_at | timestamp_ms NOT NULL | 入庫／更新時間；updated_at 是 LikeStash 增量推送 watermark 比較基準（第 10 章），任何內容變更必須 bump，推送回寫不可 bump |

IG 專屬欄位：

| 欄位 | 語意 |
|---|---|
| source_liked／source_saved（INTEGER DEFAULT 0） | 來源旗標；雙來源貼文兩者皆 1，只存一列 |
| liked_month／saved_month（TEXT NULL，'YYYY-MM'） | 各來源被哪個月窗找到；雙來源分開記 |
| understanding_status（enum pending／completed／empty／failed） | 媒體理解佇列狀態 |
| retry_count（INTEGER DEFAULT 0） | 媒體理解／AI 流程重試計數。**Threads 不可有此欄位** |

Threads 專屬欄位：

| 欄位 | 語意 |
|---|---|
| author_id（TEXT DEFAULT ''） | 作者 user_id，串文補齊時作 --author-id 過濾 |
| thread_checked（INTEGER DEFAULT 0） | 作者串文是否已補齊檢查；0＝待補佇列 |
| 串文計數欄位（如續篇數） | 記錄合併了幾則作者自回覆，供 UI 與驗證 |

### 3.4 收藏時間與排序鍵

平台不給精確收藏時間，排序靠 `collected_sort_key`（字串，DESC 排序即最新收藏在前）＋ `collection_precision` 標示可信度：

- **exact_observed**：貼文首次被 6 小時最新同步看到，sort key 為當下 ISO 時間。兩平台相同，排序高於所有推估列。
- **IG month_estimated**：回溯列 sort key 格式 `YYYY-MM-00T00:00:00#<反轉序號>`，月份為找到它的查詢窗，反轉序號保留月內 API 原始順序（API 順序即收藏順序）。liked／saved 月份分開存，排序以較新者為準的規則須在 upsert 時一致套用。
- **Threads sequence_estimated**：回溯列給遞減序號（越晚抓到的越舊、序號越小），低於所有 exact_observed 列。
- UI 時間篩選（近 7 天／30 天／3 個月以前等）以 sort key 日期判斷；月份推估列以該月計，UI 須標示為推估，不可假裝精確日期。
- **已知效能事實**：getState 回傳全部熱列（Threads 1,581 列量級目前可接受）；若收藏量成長到清單明顯變慢，需改分頁／虛擬捲動，這是未排程的未來工作，不可默默全量載入到卡死（12.7）。

### 3.5 媒體語意（寫死）

- `media_count = 0` 且 `media_type = 'TEXT_ONLY'` ＝純文字、無媒體附件（只會出現在 Threads）。
- 有媒體者 `media_count >= 1`；IG 列永遠 `>= 1`（預設 1）。
- 輪播（carousel）media_count 為子圖數（實測 2–20）；單圖／影片為 1；Threads 純文字為 0。
- 對外推送原樣輸出此語意，LikeStash 端依此判斷呈現；不可把純文字改成 count=1 湊數。

### 3.6 分類種子全表（slug／顏色／順序寫死）

兩空間共用前八類；IG 另有兩類（2027-01-02 方案 C 新增，見 7.5）。預設分類為「娛樂／生活／其他」（AI 無法歸類時的落點）。

| 順序 | 名稱 | slug | 顏色 | 適用 |
|---|---|---|---|---|
| 0 | AI／Agent／開發工具 | ai-agent-devtools | #7c3aed | 兩邊 |
| 1 | 語言學習 | language-learning | #0d9488 | 兩邊 |
| 2 | Karina／aespa | karina-aespa | #e11d48 | 兩邊 |
| 3 | 健身運動 | fitness-sports | #65a30d | 兩邊 |
| 4 | 髮型／造型 | hairstyle-fashion | #c026d3 | 兩邊 |
| 5 | 台北活動／美食／旅遊 | taipei-food-travel | #d97706 | 兩邊 |
| 6 | 金融與其他學習 | finance-learning | #0284c7 | 兩邊 |
| 7 | 攝影／拍照 | photography | #4f46e5 | 僅 IG |
| 8 | 好物／購物 | goods-shopping | #ea580c | 僅 IG |
| 9（Threads 為 7） | 娛樂／生活／其他 | life-entertainment | #78716c | 兩邊（預設） |

注意：IG 種子順序中「娛樂／生活／其他」排最後；Threads 只有八類、娛樂排第 7。種子以 name 比對補齊缺漏（ensureCategories），已存在分類不改 id、不改 slug；自訂分類 slug 自動產生並保證 UNIQUE。

### 3.7 縮圖九欄位（兩邊完全相同）

| 欄位 | 型別 | 語意 |
|---|---|---|
| thumbnail_status | enum pending／done／missing／failed，DEFAULT pending | 佇列狀態 |
| thumbnail_blob_key | TEXT NULL | blob 靜態檔案鍵；圖片 bytes 存 blob、**永不存入 SQLite** |
| thumbnail_width／thumbnail_height | INTEGER NULL | 壓縮後實際尺寸（server 驗證，不信 agent 回報） |
| thumbnail_bytes | INTEGER NULL | 檔案大小 |
| thumbnail_content_type | TEXT DEFAULT '' | 如 image/webp |
| thumbnail_is_representative_only | INTEGER DEFAULT 0 | 1＝輪播，只有一張代表圖，UI 標「代表縮圖」 |
| thumbnail_attempts | INTEGER DEFAULT 0 | 嘗試次數，上限 3（第 6 章） |
| thumbnail_fetched_at | timestamp_ms NULL | 抓取時間 |

### 3.8 `item_contents` 長內容（1:1 冷資料）

主鍵 item_id 對應 items.id。每列必存在（入庫時同步建列），欄位皆 TEXT NOT NULL DEFAULT ''（JSON 陣列欄位預設 '[]'）：

| 欄位 | 語意 |
|---|---|
| caption | IG caption／Threads 根貼文（或合併後全文，依平台） |
| hashtags／mentions | JSON 陣列字串 |
| location_name | 地點名 |
| media_summary | 媒體理解敘事摘要（IG）；Threads 對齊保留 |
| transcript | 逐字稿（IG 影片） |
| transcript_truncated | INTEGER，逐字稿是否被截斷 |
| on_screen_text | JSON 陣列，畫面文字（IG） |
| extracted_urls／extracted_entities | JSON 陣列，內文抽出的連結／實體 |
| saved_collections | JSON 陣列，IG 珍藏分類名（冷資料，v2.0 由 items 移入） |

Threads 串文合併後的完整文章存冷表；根貼文與續篇的合併規則見 4.5。冷表變更同樣要 bump items.updated_at 以觸發 LikeStash 重推。

### 3.9 `tags` 與 `item_tags`

- `tags`：id PK、name TEXT NOT NULL UNIQUE、origin TEXT NOT NULL DEFAULT 'ai'（ai／user／ig_collection）。origin 決定治理豁免：user（手動）與 ig_collection（使用者自命名珍藏分類）永不被 alias／降級／合併改動。
- `item_tags`：item_id＋tag_id 多對多；同一貼文同一標籤只一列（合併時變體去重）。
- 標籤不是 JSON 欄位、不可存逗號字串；篩選、計數、治理都靠關聯表。

### 3.10 `sync_cursors` 同步游標（每來源一列）

| 欄位 | 語意 |
|---|---|
| source_key | PK：IG 為 ig_liked／ig_saved 兩列；Threads 為 threads_liked 一列 |
| current_month | IG 月窗回溯目前月份 'YYYY-MM'（Threads 不用） |
| next_cursor | 續頁 cursor；回溯完成後為 NULL（終局語意見 4.3，不可誤判為未開始） |
| month_seq | IG 月內序號計數（產生反轉序號） |
| backfill_status | idle／running／paused／paused_rate_limit／completed |
| backfill_done | INTEGER 0/1；**終局且單調**，一旦 1 永不清除（4.3） |
| target_count | 平台回報總數，僅作進度分母估計，**永不是終止條件** |
| last_latest_sync_at | 上次 6 小時最新同步時間 |
| last_error | 最近錯誤訊息（429 原因呈現在 UI） |
| updated_at | 列更新時間 |

### 3.11 `app_settings` key-value

key PK、value TEXT。已用鍵（重建時照此命名，不可另創同義鍵）：

- 設定類：`auto_archive_action`、`auto_archive_before_days`（自動歸檔，預設關）、`saved_filters`（常用篩選，上限 20 組，同名覆寫）。
- 快取／狀態類：`daily_review`（每日回顧當日 2 則）、`last_collection_sync_at`、`last_tick`、`last_digest_run`、`last_thread_enrich_at`、`last_thumbnail_batch_at`、`backfill_cooldown_until`。
- 進度紀錄類：`sync_progress_log`（Threads 回溯每輪 pages／new／duplicate，最近 20 輪）、`digestion_progress_log`（消化批次結果，最近 20 輪）、`digestion_batch_pending`、`thumbnail_batch_progress`、`understanding_batch_progress`、`category_rewritten_by_enrich`（補齊後分類改寫累計，v3.4 起；此前歷史未記錄、不可估計）。
- 標籤治理類：`tag_aliases`（alias 對照 JSON）、`tag_demoted`（降級詞）、`tag_blocked`（被擋新詞與出現貼文數）、`tag_canonical_extra`（晉升／專有名詞白名單）。
- 一次性套用備份／紀錄類：如 `tag_governance_backup_v25`、`other_split_backup_v26`、`other_split_scheme_c_v26`（冪等標記＋逐項還原對照）。
- 索引維護類：`fts_rebuild_pending`／`fts_rebuild_required`、`search_text_rebuild_required`（migration 後一次性重建旗標）。

### 3.12 `external_push_state` 推送狀態（1:1）

item_id PK、pushed_item_updated_at（上次成功推送時 items.updated_at 的值）、thumbnail_pushed_at、push_attempts、last_push_error。獨立成表的原因：記錄推送不可 bump items.updated_at，否則 watermark 自我觸發、永遠推不完。待推判斷：`items.updated_at > COALESCE(pushed_item_updated_at, 0)`，且佇列查詢必須 LEFT JOIN 本表（無列者也要入列），見第 10 章。

### 3.13 FTS5 虛擬表 `items_fts`

- FTS5 trigram tokenizer，索引 items.search_text；含 5 張 shadow 表，屬正常結構、不可手刪。
- 延遲建立：runtime SQLite 若無 FTS5，自動退回 LIKE 搜尋並在 searchItems 回報實際模式。
- 列數與 items 不一致（drift）或 migration 旗標要求時重建；search_text 由 refreshSearchTexts 統一維護（摘要、分類、標籤、作者、冷文重點正規化後串接），任何內容變更路徑都要經過它，不可只改冷表忘了索引。

### 3.14 索引與約束清單

- categories.name UNIQUE、categories.slug UNIQUE index。
- items.media_id UNIQUE；items.category_id index、items.status index、collected_sort_key DESC 排序 index。
- item_tags 以 (item_id, tag_id) 唯一；tags.name UNIQUE。
- 外鍵語意由應用層維護（刪分類不可刪貼文；貼文 category_id 失效時呈現預設分類）。

---

## 4. 收集流程

### 4.0 通則：背景任務模式

所有平台讀取都經背景任務，指示必須寫死邊界，agent 不可自由發揮：

1. 先跑 accounts 取得帳號 id。
2. 只抓「一單位」：一頁 50 則、或一批理解 20 則、或一批縮圖（自動 10／手動 30）。指示明寫「不要再翻頁、不要重試」。
3. 對新貼文做分類（只能選既有分類表）、摘要、標籤（受第 7 章治理約束，生成時餵入全部 canonical 詞彙）。
4. 結果經 save 類 action 回寫；server 端 upsert，人工欄位永不覆寫、空欄位不覆寫非空值（「非空才更新」）。
5. 遇 429：立即停止、已抓到的先存、回報 rate_limited，server 把來源設為 paused_rate_limit（5.4）。不可在同一任務內重試或改抓其他來源繞過。

### 4.1 IG 月窗回溯（雙來源分開狀態機）

- 範圍：收藏時間 2026-01-01 起。liked 與 saved 各自一列 sync_cursors，各自的 current_month＋月內 cursor＋序號，互不干擾；tick 交替推進兩來源。
- 走法：從當月往回逐月，月窗查詢 `--since YYYY-MM-01 --until 次月-01 --limit 50 [--after cursor]`；月內翻完（has_next_page=false）才退到上一個月。
- **終止條件（寫死）**：2026-01 月窗走完，兩來源皆然。`--since 2026-01-01` 的 total_count（初期估計愛心 618、珍藏 15）只是進度分母估計，**永不可當終止條件**——實測最終愛心 589 即完整，差額不是漏抓。
- 收藏月份即查詢窗月份；同貼文被兩來源找到時合併為一列，source 旗標與 liked_month／saved_month 分開記，不重複建列。
- 珍藏分類對映：回溯完成後每週一次，逐命名分類分頁取成員 media_id，與已收錄者交集後寫入 saved_collections 並轉成 ig_collection 來源標籤；只標記、不新增收錄、不回寫 IG。

### 4.2 Threads 全量回溯

- 走法：`liked-media --first 50 [--after cursor]` 由新到舊翻完全部歷史；每 tick 一頁（duplicate fast-skip 例外，見下）。
- **終止條件**：某頁 has_next_page=false，即到達可抓清單末端，設 backfill_done=1、status=completed、next_cursor=NULL。totalCount（1,718）只作分母呈現；收錄 1,581 即完成，137 差額保留雙數字呈現並註明原因未證實（可能含已刪除／不可見愛心），**不可改分母湊 100%**，UI 顯示「可抓取清單已抓完（回溯完成）」100%＋保留 1,581／1,718。
- **duplicate-page fast-skip**：cursor 過期重置或異常時，回溯可能重走已收錄區間（實測 2026-12-31 卡在深度約 750、每輪幾乎全重複）。規則：一輪內若抓到的頁 ≥90% 為已收錄，立即同輪抓下一頁，最多 5 頁；遇到大多新貼文的頁、清單末端或 429 即停（429 仍暫停，已抓新貼文先存）。已知貼文以 media_id 全量比對，**不可重新分類、不可覆寫已補齊的摘要／分類／標籤**。
- 每輪寫入 sync_progress_log（抓了幾頁、新增幾則、重複跳過幾則、收錄／總數、backfillDone 變化），保留最近 20 輪，UI 可查——「數字沒動」必須能從紀錄診斷，不可猜。
- **ETA 規則**：重走已知區間時 UI 不顯示剩餘時間估計；只有到達未收錄前緣後才可估。不可用「剩餘筆數÷速率」推完成時間（cursor 深度未知時必然誤判，歷史教訓）。

### 4.3 backfill_done 終局性（最重要的一條狀態規則）

`backfill_done` 一旦為 1，**任何後續寫入都不可清除它、不可重種 cursor**：最新同步、cursor 過期、錯誤、429 皆然。

歷史缺陷（2027-01-01）：回溯完成後 next_cursor 為 NULL，舊邏輯把「next_cursor 空」誤判為「尚未開始」，6 小時最新同步因此重種 cursor 並清除完成狀態，整夜重走已收錄區間。修復後完成狀態為終局，並以生產驗證：修復後第一次最新同步（50 抓取／0 新增／50 重複）未復活回溯。

重建與改版時必須稽核**所有**寫入 backfill_done／next_cursor 的路徑（含空結果分支、例行同步、錯誤處理），並在下一次例行同步實際跑完後再驗證一次，才可宣稱修好。

### 4.4 最新同步（6 小時增量）

- 每來源距上次最新同步超過 6 小時，tick 優先跑最新同步：抓最新一頁（IG 雙來源各一頁、Threads 一頁），新貼文以 exact_observed 入庫。
- 回溯未完成期間最新同步照常跑（不因回溯而停），但同 tick 只做一件事（第 5 章優先序）。
- 最新同步抓到的已知貼文只合併來源旗標等非人工欄位，不覆寫使用者狀態與已補齊內容。

### 4.5 Threads 串文補齊（作者自回覆合併）

- 問題：愛心清單只有根貼文，作者常在自己的回覆續寫全文；只存根貼文會缺內容（歷史教訓：初版全文檢視缺續篇，被使用者抓到）。
- 規則：佇列為 thread_checked=0 者，批次 50；以 fetch-post-comments（每批最多 10 個 post id、asc、limit 50）取回覆，只合併**作者本人**的續篇，依序接在根貼文後存入冷表；若按愛心的貼文本身是串文中段，只補它之後的續篇，不往前補。
- 補齊後以完整文章重寫摘要、分類、標籤（category_custom=1 鎖定者不改分類；手動標籤不動；AI 標籤經治理正規化）；分類實際被改寫者累計 category_rewritten_by_enrich。
- 回溯／最新同步的新貼文先以根貼文入庫、thread_checked=0，**頁面同步時不可逐則抓串文**（請求量爆炸、429 主因之一），一律排入消化佇列。

### 4.6 IG 媒體理解

- 佇列為 understanding_status=pending 者，批次 20，一次 media-understanding 呼叫帶全部 media id。
- 結果寫入 transcript／on_screen_text／media_summary；無內容標 empty（終局，不再排隊）；失敗標 failed 並計 retry_count，不可無限重試。
- 理解完成後以完整內容重寫摘要、分類、標籤（鎖定與手動標籤規則同 4.5）。
- **回溯期間禁止內嵌媒體理解**：回溯頁的新貼文只用 caption＋清單內嵌 understanding 做初步分類，understanding_status 留 pending，排入回溯後消化（方案 A，5.1）。歷史上「一頁回溯＋內嵌理解 20 則＋縮圖 30 張」同小時疊加是連續 429 的主因。

### 4.7 分類／摘要／標籤生成與重寫規則

- 分類只能從該空間分類表選（IG 10、Threads 8）；無法歸類落預設「娛樂／生活／其他」，不可自創分類。
- 英文內容判讀規則（方案 C 定案）：主體是感情語錄的英文片段歸娛樂，不可因語言是英文就歸語言學習；真正語言教學才歸語言學習。
- 摘要以貼文主體為準；補齊／理解完成後重寫一次，之後不再自動重寫。
- 標籤生成餵入全部 canonical 詞彙＋地點規則，輸出經治理管線（第 7 章）才入庫；手動標籤（origin=user）永不被 AI 流程增刪改。
- category_custom=1 的貼文，任何自動流程不可改其分類；分類稽核與拆分套用亦然。

---

## 5. 消化佇列與方案 A（速率與排程節奏）

### 5.1 方案 A：回溯優先、分階段消化（2026-12-30 IG、12-31 Threads 定案）

背景：舊制 30 分鐘 tick 同時輪替回溯、內嵌理解、縮圖批次，三種請求同小時疊加，IG 連續兩天在恢復後約 2.5 小時撞 429。方案 A 把節奏降下來並嚴格分階段：

**每個 60 分鐘 tick 只做一件事**，依序判斷：

1. 來源處於 paused_rate_limit → 本 tick no-op（等手動恢復）。
2. 最新同步到期（>6 小時）→ 跑最新同步。
3. 回溯未完成 → 跑一頁回溯（Threads duplicate fast-skip 最多 5 頁為唯一例外）。此階段**不跑**自動串文／理解、**不跑**自動縮圖。
4. 回溯完成 → 先消化內文佇列（Threads 串文 50／批；IG 媒體理解 20／批），佇列清空後才消化縮圖（自動 10／批）。兩佇列永不同 tick 並跑。
5. 全部佇列清空 → tick 只剩 6 小時最新同步與新貼文的後續消化。

模式由既有 backfill_done 推導，不另設旗標（舊 sync_turn 設定已棄用、不可再讀）。

### 5.2 批次大小全表（寫死，改動需使用者核准）

| 工作 | 批次 | 觸發 |
|---|---|---|
| 回溯／最新同步 | 50 則／頁 | tick（Threads 重複頁 fast-skip 上限 5 頁／輪） |
| Threads 串文補齊 | 50 則／批 | 回溯後 tick；手動按鈕同 50 |
| IG 媒體理解 | 20 則／批 | 回溯後 tick；手動按鈕同 20 |
| 縮圖（自動） | 10 張／tick | 內文佇列清空後 tick |
| 縮圖（手動） | 30 張／批 | UI「補封面圖」按鈕，不受 staging 限制 |
| LikeStash 文字推送 | 50 則／批，120 秒 timeout | 6 小時排程 |
| LikeStash 縮圖上傳 | 併發 3，每平台每輪上限 60 | 6 小時排程 |

現況推估（2027-01-02，僅供理解量級、不可承諾完成時間）：Threads 縮圖待抓約 1,236 張 ÷ 10／小時 ≈ 125 輪；IG 縮圖待抓 258 ≈ 27 輪；IG 媒體理解待處理 15，約 1 輪後轉入縮圖階段。實際受 429 暫停、最新同步插入、新貼文新增影響，一律以狀態卡即時數字為準。

### 5.3 tick 錯開

IG tick 每小時整點、Threads 每小時半點（Asia/Taipei），避免同時發請求。排程 job id 沿用歷史名稱（ig-collection-sync-30m、threads-liked-backfill-30m），名稱含 30m 但實際為 60 分鐘，不可因名稱誤判頻率；核對頻率看排程設定本身（第 11 章）。

### 5.4 429 處理（寫死）

1. 任一請求回 429：**立即停止該單位工作**，已抓到的資料先存入庫（不可整批丟棄）。
2. 來源狀態設 paused_rate_limit，last_error 記錄原因；UI 顯示暫停橫幅與恢復按鈕（回溯已完成時恢復入口也必須可見，歷史上曾被藏住、已修）。
3. **不自動重試、不自動恢復、不縮短冷卻**。恢復只能由使用者在 UI 按恢復，或使用者明確指示 Muse 手動恢復（可排一次性排程於指定時間恢復，恢復後驗證並回報；再撞 429 就停下等使用者決策）。
4. 暫停期間 tick 照常觸發但 no-op；LikeStash 同步不受影響（推的是已入庫資料）。
5. 不反覆催促使用者恢復；通知一次、說明現況與選項即可。
6. 恢復後若短時間再撞 429，先做唯讀請求組成分析（哪幾種請求疊加），提出降速方案給使用者選，不可自行改速率。

### 5.5 手動按鈕與自動 staging 的關係

手動按鈕（立即同步、補齊串文／理解、補封面圖、暫停／恢復）隨時可用，不受方案 A 階段限制，批次大小如 5.2 表。手動操作同樣受 429 規則約束：撞限速即停並進入 paused_rate_limit。自動 tick 不可因為手動跑過就加速或跳過佇列順序。

### 5.6 剩餘輪數估計算法

狀態卡顯示：目前階段、該佇列待處理數、每輪批次、剩餘輪數＝ceil(待處理 ÷ 批次)。必須標示為估計、不含 429 暫停與最新同步插入；不可換算成「某月某日完成」的承諾。上一輪紀錄（批次、成功／missing／失敗）自 v3.4／v2.4 起累積，之前的歷史不可得、UI 明示，不可估計補造。

---

## 6. 縮圖管線

### 6.1 為什麼需要備援查詢

IG 與 Threads 的清單／詳情都不回貼文圖片（IG media_thumbnail_url 恆 null）。唯一路徑是備援查詢 `hatch-zeitgeist --raw --post-url <URL>`，逐則回一張**代表縮圖**：Reels 封面、輪播最佳一張、單圖照片、影片封面幀、連結預覽圖。原圖與輪播全集拿不到，這是平台限制、不是 bug。

覆蓋率現實（Threads 抽樣）：純文字約 70%，其中約半數有連結預覽圖，真無圖約 32%，代表圖覆蓋上限約三分之二。Threads 卡片因此以文字摘要為主、分類色卡墊底；IG 則可做封面牆。不可承諾「每則都有圖」。

### 6.2 抓取與儲存規格（使用者 2026-12-13 定案）

1. 批次：自動 10／tick、手動 30／批（5.2）；逐則查詢、逐則下載。
2. 圖片連結為簽名 CDN，約 4–5 天過期：**必須下載存檔，永不 hotlink、永不把平台 URL 當長期資產**。
3. 壓縮：長邊 ≤1600px，WebP 或 JPEG quality 82（保留 Karina、髮型等類別細節；實測 3024×4032、4.3MB 輪播圖壓成 1200×1600 WebP 約 612KB）。
4. 存放：blob 靜態檔案（ctx.blobs），**不入 SQLite**；DB 只存九欄位 metadata（3.7），寬高由 server 驗證實際 bytes，不信 agent 回報值。
5. 輪播只存一張，thumbnail_is_representative_only=1，UI 標「代表縮圖」。
6. **抓一次、雙邊共用**：同一張圖供空間顯示與 LikeStash 推送，永不為網站重抓平台。
7. 抓不到圖：thumbnail_status=missing，UI 維持分類色卡；failed 與 missing 計入 attempts，上限 3 次，達上限不再排隊（不可無限重試燒請求）。
8. Threads 本地預篩：thread_checked 且純文字（media_type='TEXT_ONLY'）且無抽出連結者，直接本地標 missing，**不發備援查詢**（實測一次預標 120 則）。
9. 429：同 5.4，整批停、已存先存、paused_rate_limit、手動恢復。

### 6.3 metadata 與推送銜接

thumbnailManifest action 回傳已抓縮圖清單（media_id、blob 參照、width、height、bytes、content_type、is_representative_only、categoryName／categorySlug），供 LikeStash 同步取用（第 10 章）。推送規格上限：檔案 ≤2.5MB、長邊 ≤1600px、webp／jpeg／png；本地圖若超限，推送前先降規格，不可原樣硬送。

---

## 7. 分類與標籤治理

### 7.1 分工原則

- **分類固定**：IG 10 類、Threads 8 類（3.6），AI 只能選、不能創；新增分類是使用者決策（需 dry-run 數據支持，見 7.5）。
- **標籤自由生成但受治理**：標籤是跨分類的細粒度篩選軸；放任生成必然長尾爆炸（實測 IG 442 個標籤、78% 只用一次，篩選價值近乎零），故 canonical 詞彙＋alias＋准入規則三件套缺一不可。

### 7.2 標籤合併方法（dry-run 先行，寫死流程）

任何標籤／分類大整理一律：①唯讀稽核（總數、單次使用占比、近義詞例）→ ②唯讀 dry-run 叢集對照表（模擬合併後數字、邊界案例列出）→ ③使用者核准（可加修正，如地點粒度）→ ④備份 app.db → ⑤套用（alias／降級表入 app_settings、手動標籤不動）→ ⑥重數驗證並回報實際 vs 模擬差異 → ⑦受影響貼文 bump updated_at 由 LikeStash 既有同步重推。

實績（供重建時理解量級）：IG 2027-01-01 合併 545→84 列（使用中 319→77、單次使用 242→22、指派 1,448→1,287，410 個 alias、63 個降級詞）；Threads 2027-01-02 比照辦理，使用中 172→64、單次使用 124→8（94 alias、26 降級）。真子題不合併（英文口說／單字／發音／文法、Agent 工程／架構／實作、Karina／aespa、多益／雅思等）。

### 7.3 地點標籤城市粒度規則化

旅遊／美食地點標籤保留城市粒度，但形式統一為「城市＋後綴」，後綴僅四種：**景點／美食／咖啡廳／活動**（如台北美食、台中景點、釜山咖啡廳）。變體一律正規化：美景／必去→城市景點、必吃→城市美食、咖啡→城市咖啡廳、旅遊→城市景點（日本旅遊、韓國旅遊等國家級慣用詞保留）；區級地名歸城市（信義區美食→台北美食、台北夜景→台北景點）。目的：同一城市的景點能一次篩齊，不可出現台中景點／台中美景／台中必去並存。

### 7.4 生成准入與防再生

合併後若生成端不設防，詞彙會立刻再長（實測 IG 一夜 77→85，來自媒體理解刷新；舊正規化只改已知變體、新詞直接建列）。現行規則（IG v2.5、Threads 對應機制相同）：

AI 生成標籤在唯一寫入關口（setItemTags origin='ai'，涵蓋回溯、最新同步、理解／串文重寫所有路徑）依序處理：

1. 是既有 canonical 詞 → 原樣入庫。
2. 是 alias → 改寫為 canonical 目標；是降級詞 → 丟棄。
3. 符合城市地點形式（7.3）→ 登記為 canonical 地點詞。
4. 是專有名詞白名單（tag_canonical_extra，如 Claude、IELTS 對應詞等）→ 入庫。
5. 其餘新詞：能以包含／後綴規則對應到最接近 canonical 者映射之；否則擋下、記錄於 tag_blocked（出現過的不同貼文數、最後出現時間、映射目標）。**同一新詞出現在 3 則不同貼文後晉升 canonical**，讓真新主題能進來、一次性雜詞進不來。
6. 手動標籤（origin=user）與珍藏分類標籤（origin=ig_collection）完全豁免，不映射、不擋、不降級。

生成指示餵入全部 canonical 詞彙並明示地點規則，讓 AI 優先重用既有詞。Threads 差異：生成詞彙另固定附加跨平台互補詞（見 7.6），其餘准入邏輯相同。

### 7.5 分類稽核與「其他」拆分（方案 C 全過程）

分類稽核（唯讀、常駐面板）：各分類筆數與占比、「娛樂／生活／其他」與未分類占比、手動鎖定筆數、補齊／理解後分類改寫數（v3.4／v2.4 前未記錄、明示不可得）。稽核只呈現，不自動重分類。

IG 實例（2027-01-02）：稽核發現「其他」224 則（37.1%）為最大類，dry-run 叢集（感情／情侶 53、旅遊 31、攝影 31、搞笑影視音樂 30、穿搭保養 28、好物 18、英文 13 等）後提出三方案，使用者選方案 C 混合：歸回現有分類＋新增攝影／拍照、好物／購物兩 IG 專屬分類。套用前備份原分類對照（other_split_backup_v26，可逐項還原）、冪等 action（applyOtherSplitSchemeC）、鎖定與標籤不動；實際移動 125 則（英文 13 則中 10 則主體為感情語錄、依 4.7 規則留在娛樂，與預估差 10 則，須如實回報差異原因），「其他」224→99。Threads 同期稽核健康（AI 類 54.3%、「其他」148＝9.4%、未分類 0、鎖定 0），不拆分。**一邊的結論不可套到另一邊。**

### 7.6 跨平台標籤對齊（方案甲，2027-01-02）

兩邊 canonical 詞彙各自治理後，唯讀比對發現同名對齊 12 個、五組小分歧。使用者選方案甲：改名對齊＋生成詞彙互補。處置：英文保留 IG 子題粒度（Threads「英文學習」逐筆拆回子題、「英文Podcast」併入聽力練習、IG IELTS→雅思）、旅遊攻略→旅遊景點、保養→美妝保養、健康知識→健康保健、求職面試→職涯發展；生成詞彙互補（IG 補城市＋活動形式與聖誕市集／英文閱讀／聽力練習，Threads 補好物推薦／韓文學習）。結果同名對齊 12→20，IG 使用中 82、Threads 66，手動標籤不動，alias 同步更新（IG 413、Threads 93）。原則：對齊是改名與互補，不是把一邊詞彙整套複製到另一邊。

---

## 8. UI 介面完整規格

兩空間 UI 結構一致（Threads 以文字為主、IG 封面較突出），繁體中文，所有時間顯示 Asia/Taipei 並標示為台北時間（不可顯示 UTC 讓使用者換算）。

### 8.1 版面結構（由上而下）

1. **頁首狀態列**：已收錄總數（Threads 並列 totalCount 與完成語意，4.2）、回溯進度（IG 雙來源月份／完成；Threads 完成狀態）、佇列待處理數、429 暫停橫幅（原因＋恢復按鈕，任何狀態下都必須可見可按）。操作按鈕：立即同步、暫停／恢復、補齊串文（Threads）／補齊理解（IG）、補封面圖、設定。
2. **消化狀態卡**（v3.4／v2.4）：目前階段（回溯／串文補齊或媒體理解／縮圖／待命）、各佇列待處理／完成／missing／failed 數、上一輪實際結果（批次、成功、missing、失敗、分類改寫數）、下一輪時間（台北時間，IG 整點／Threads 半點）、剩餘輪數估計（5.6）、429 暫停原因。目的：使用者不用問「是不是沒動」，畫面直接看得到；數字必須來自即時查詢，不可寫死或快取舊值冒充。
3. **分類稽核面板**（唯讀）：分類分布與占比、其他／未分類／手動鎖定數、改寫累計（不可得時明示）。只呈現、不提供一鍵重分類。
4. **篩選列**：見 8.3。
5. **檢視分頁**：全部／待看／待實作／永久參考／星號／未讀／封存；封存項目只在封存分頁出現。
6. **清單／卡片牆**：預設清單（IG 定案 list 為預設），可切卡片牆。卡片含縮圖（輪播標「代表縮圖」、無圖用分類色卡）、摘要、作者、分類、標籤、來源徽章（IG 愛心／珍藏）、收藏時間標籤（推估須標示）、狀態。
7. **每日歷史回顧**：見 8.5。
8. **批次工具列**：勾選後出現於底部，見 8.4。

### 8.2 詳情展開（冷內容 lazy load）

點開卡片才以 getItemContent(id) 載入冷文：caption／串文全文、逐字稿、畫面文字、媒體摘要、抽出連結與實體、珍藏分類、原文連結。展開同時標記已讀。不在空間內播放影片（連回原文）。載入中與載入失敗要有明確狀態，不可空白一片讓使用者猜。

### 8.3 篩選（組合交集）

- 主分類（切換分類**不可清掉**已選標籤，v3.4／v2.4 修復點）、多標籤 **AND**（同時符合全部所選標籤；legacy 單一 tag 參數保留相容）、來源（IG 愛心／珍藏）、狀態／已讀、時間範圍（依 collected_sort_key）、全文搜尋（第 9 章）。全部條件取交集，即時顯示符合筆數。
- **常用篩選**：可命名儲存目前組合、套用、刪除；上限 20 組、同名覆寫，存 app_settings.saved_filters。清除篩選一鍵回到全部。
- 篩選結果必須與 bulk 操作、匯出共用同一份 criteria（currentFilter 帶 tags 陣列），不可各算各的。
- 驗收抽測範例（歷史實測）：Threads #AI工具＋#開源專案 AND 得 59 則；IG 分類＋台北美食＋台北咖啡廳 AND 得 1 則；儲存後清除再套用能還原。重建後以當時資料重算比對，不可拿歷史數字當預期值。

### 8.4 單則與批次操作

- 單則：已讀／未讀、星號、狀態（待看／待實作／永久參考／封存）、改分類（自動鎖定 category_custom=1）、改標籤（手動標籤 origin=user）、備註（≤1,000 字）。
- 批次：逐則勾選、Shift 連選、全選符合篩選者；工具列提供已讀／未讀、狀態、分類、加標籤、匯出選取。**超過 50 則二次確認**；預設略過星號精選（與永久參考保護）並回報略過數。bulk 單次 ID 上限 5,000。
- 自動歸檔設定：預設**關閉**。開啟後，未讀、未星號、未封存且收藏超過指定天數者，於保存設定時與每 tick 自動標已讀或封存。不可預設開啟。

### 8.5 每日歷史回顧

同日固定 2 則舊收藏（存 app_settings.daily_review，重整不換題）；候選為收藏逾 30 天、未封存者，優先待實作／永久參考，其次星號，再其次全部舊收藏；已檢視者 14 天冷卻（last_reviewed_at）。操作：「在 IG／Threads 開啟」或「已回顧」。

### 8.6 Markdown 匯出

後端 exportMarkdown 讀冷表產生檔案下載（全部或選取），含作者、分類（含 slug）、摘要、原文連結、來源、收藏時間標籤、發布日期、狀態、標籤、珍藏分類、備註、caption／全文、逐字稿、畫面文字。不打包圖片。

### 8.7 空狀態、錯誤狀態、手機版面

- 空清單（篩選無結果、佇列清空、尚無收錄）顯示原因與下一步，不可只剩空白。
- 429、同步錯誤、詳情載入失敗顯示原因與恢復入口；錯誤訊息不可吞掉只顯示「失敗」。
- 手機版面：篩選列可捲動、卡片單欄、批次工具列不遮擋內容、按鈕觸控面積足夠。交付前以手機寬度實際檢視，不可只看桌面版宣稱完成。

---

## 9. 搜尋

- **混合搜尋（2026-12-13 定案）**：查詢詞 ≥3 字走 FTS5 trigram 索引；1–2 字 trigram 索引不到，退回 LIKE '%詞%' 子字串比對並設結果上限。多詞查詢取 AND。
- 搜尋範圍：items.search_text 正規化串接之內容——摘要、分類名、標籤、作者、caption／串文、逐字稿、畫面文字、媒體摘要等重點文字。searchItems 回傳符合 ID、實際使用模式（fts／like）、總數，UI 顯示模式與筆數。
- FTS 不可用時（runtime 無 FTS5）全退 LIKE 並如實回報模式，不可假裝用了索引。
- 重建時機：migration 旗標（fts_rebuild_required／pending、search_text_rebuild_required）或 FTS 列數與 items drift 時，一次性重建並清旗標；平時由 refreshSearchTexts 增量維護。
- 驗收抽測（歷史實測型態）：「健身運動」走 FTS、「健身」走 LIKE、「Karina」走 FTS，筆數與資料庫重算一致。重建後以當時資料驗證模式切換正確即可。

---

## 10. LikeStash 串連

### 10.1 架構與隱私邊界

LikeStash 是使用者自建收藏網站：Next.js，部署於 GCP Cloud Run，PostgreSQL＋Cloud Storage（私有 bucket），網域 likestash.final898y.com。**公開／未登入只見分類色卡、摘要、原文連結；縮圖與全文僅登入後載入。** 兩空間是資料來源端，網站是呈現端；connector 只推送與讀 pending 狀態，不從網站讀回收藏、不改動 IG／Threads。

未閉環項（2027-01-02）：公開站分類色卡若以 slug 對照，尚需新增 photography／goods-shopping 兩色，否則 IG 新分類在網站可能顯示預設色。重建／維運時須查證並補上，不可假設已處理。

### 10.2 API 契約

認證：單一 Bearer key（安全儲存，2.3），只呼叫 likestash.final898y.com，關閉 redirect。helper：`~/workspace/custom-connectors/custom.likestash/bin/likestash_sync.py`，`verify` 為唯讀驗證（兩平台 pending-thumbnails 各 limit 5，HTTP 200 即憑證與 host 綁定正常），`sync 60` 為正式同步（參數為每平台縮圖上傳上限）。

| 端點 | 用途 | 規格 |
|---|---|---|
| POST /api/v1/collections/import | 推送文字項目（upsert） | 上限 250／批；實際同步用 **50／批、120 秒 timeout**（100／批曾連兩輪逾時，2026-12-16 降為 50；調高需先有成功輪次計時證據） |
| POST /api/v1/collections/thumbnail | 上傳代表縮圖 | multipart：metadata JSON＋圖檔；webp／jpeg／png、≤2.5MB、長邊 ≤1600px；併發 3 |
| GET /api/v1/collections/pending-thumbnails | 讀網站端待圖清單 | limit 1–500；列 thumbnail 狀態 pending／failed 的 media_id |

推送內容：以 media_id 為鍵，帶 category_name＋category_slug（**永不帶本機 category_id**）、摘要、冷文、標籤、媒體語意（IG media_count≥1；Threads 純文字 TEXT_ONLY／0）、縮圖 metadata（寬高、is_representative_only）。

### 10.3 watermark 與三段狀態（不可混為一談）

- 待推文字：items.updated_at > COALESCE(pushed_item_updated_at, 0)。佇列查詢 LEFT JOIN external_push_state＋COALESCE，無推送列者也入列（防漏推，D9）；明列欄位名（D11）。
- import 回應 results 逐筆給 media_id、pushed_item_updated_at、needs_thumbnail_upload；helper 只把**已確認**結果寫回 external_push_state（recordExternalPush 不碰 items.updated_at），未確認者留待下輪。批次逾時視為未確認而非失敗：不寫 watermark，下輪以 upsert 重推同一批，安全冪等。
- needs_thumbnail_upload=false 且本地 thumbnail_status='done'：代表網站已有圖，helper 補寫 thumbnail_pushed_at 避免每輪重選（2026-12-23 修復，曾有單則累計 31 次推送嘗試）；本地未抓到圖者**不可**補寫，否則掩蓋未來上傳。
- 三段狀態分開呈現與回報：①文字待推 ②已抓未推縮圖 ③未抓縮圖（組織器佇列未消化）。網站 pending-thumbnails 清單多屬③，**不是同步積壓**。現行「完全清空」通知定義（文字＋縮圖皆零）與③綁在一起、短期不會觸發；重新定義曾提出但使用者未決，**不可自行更改定義或反覆詢問**，回報時三段分開列數字。
- 通知規則：例行進度靜默；完全清空或出錯才通知（出錯附平台、錯誤摘要、成功數）。

### 10.4 同步排程

likestash-sync 每 6 小時跑 `likestash_sync.py sync 60`（第 11 章）。文字 50／批、縮圖併發 3、每平台每輪上限 60。2027-01-02 狀態：兩邊文字待推歸零（IG 168＋Threads 24 匯入、0 錯誤）；縮圖待推隨組織器消化進度逐步清。

---

## 11. 排程與維運

### 11.1 排程清單（現行）

| id | 頻率（Asia/Taipei） | owner | 行為 |
|---|---|---|---|
| ig-collection-sync-30m | 每 60 分鐘，整點 | IG 整理 goal | 呼叫 IG 空間 syncTick（方案 A）；429 暫停時 no-op |
| threads-liked-backfill-30m | 每 60 分鐘，半點 | Threads 整理 goal | 呼叫 Threads 空間 backfillTick（方案 A）；429 暫停時 no-op |
| likestash-sync | 每 6 小時 | LikeStash 網站 goal | 跑 likestash_sync.py sync 60；清空或出錯才通知 |

歷史一次性排程（手動恢復、進度查核、完成監視 watch）用完即移除；完成監視類 watch 已於 2026-12-14 移除，不可假設仍存在。job id 含 30m 為歷史命名，實際頻率以設定為準（5.3）。

### 11.2 排程稽核方法（歷史事故）

2026-12-20 前後，兩空間自動同步排程被系統標記 paused_for_completed_goal 而停用（enabled=false），回溯未完成卻停了約 58 小時，直到唯讀稽核才發現。教訓寫死：

- **驗證排程看 enabled 狀態＋last run 紀錄，永不由 tracked item／goal 完成狀態推測排程在跑。**
- 數字長時間沒動時，先查：排程 enabled？last run 何時、結果？來源是否 paused_rate_limit？sync／digestion progress log 最近幾輪做了什麼？再下結論。相信使用者看到的畫面（數字沒動就是沒動），立即唯讀重查，不可先安撫再說。
- goal／tracked item 標記完成前，確認其名下排程是否仍需運作；完成標記可能連帶停用排程。

### 11.3 備份與套用原則

- 任何 schema migration、標籤合併、分類拆分、治理套用前：備份整個 app.db（命名如 app.db.pre-tag-merge-YYYYMMDD.bak），並在 app_settings 存受影響列的還原對照（逐項可還原）。
- 套用 action 必須冪等（重跑不重複移動、不重複計數），以 app_settings 標記記錄已套用。
- 套用後重數驗證：總數不變、分布前後對照、鎖定與手動標籤未動、LikeStash 待推量合理；實際與 dry-run 預估有差異時查明原因並如實回報（如方案 C 英文重判差 10 則）。
- 不直接手改 app.db；查核唯讀，變更走 action 或受控腳本。備份還原是最後手段，還原前先確認會不會遺失備份後的新收錄。

### 11.4 例行維運檢查清單

每週或使用者詢問進度時，唯讀查：兩空間收錄數、佇列（串文／理解／縮圖 pending-done-missing）、來源狀態與 last_error、三排程 enabled＋last run、LikeStash 三段狀態（10.3）、標籤使用中數量是否異常成長（再生警訊）、「其他」分類占比是否再膨脹。回報用實際數字＋台北時間，不用舊快照。

---

## 12. 已知問題與坑全集

每項格式：症狀／根因／修法／防再發。重建時逐項對照，確認設計已避開。

### 12.1 空 next_cursor 復活回溯
症狀：回溯完成後收錄數又緩慢增加、tick 重走舊貼文。根因：完成後 next_cursor=NULL，舊邏輯誤判未開始，最新同步重種 cursor 並清 backfill_done。修法：backfill_done 終局單調（4.3）。防再發：稽核所有寫入路徑，修復後等下一次例行同步跑完再驗證。

### 12.2 完成狀態被例行工作清除
同 12.1 的一般化：任何終局狀態（backfill_done、understanding empty、thumbnail missing 達上限）都不可被例行同步、錯誤處理、空結果分支重置。設計狀態機時逐一列出每個狀態的寫入者。

### 12.3 429 連鎖
症狀：恢復後數小時再撞限速、佇列全停。根因：回溯＋內嵌理解＋縮圖三種請求同小時疊加。修法：方案 A 分階段、60 分鐘 tick、一次一件事（第 5 章）。防再發：新增任何自動請求前先算它與既有請求的疊加；速率變更需使用者核准並附請求組成分析。

### 12.4 標籤長尾與再生
症狀：標籤數百個、單次使用占八成，篩選失效；合併後隔夜又長新詞。根因：AI 自由生成、舊正規化放行新詞。修法：canonical＋alias／降級＋准入＋3 則晉升（7.4），所有 AI 寫入路徑共用同一關口。防再發：例行檢查使用中標籤數，異常成長先查哪條寫入路徑漏了治理。

### 12.5 分類「其他」大雜燴
症狀：「娛樂／生活／其他」變最大類。根因：分類表未涵蓋實際分布（IG 攝影、好物量大卻無分類）。修法：稽核→dry-run 叢集→方案比較→使用者核准→備份套用（7.5）。防再發：分類分布以實際資料為準，不把一平台的分類假設套到另一平台；「其他」占比例行監看。

### 12.6 估計分母誤當終止條件
症狀：以為少抓了幾十則、遲遲不宣稱完成或反覆重抓。根因：total_count 含不可抓項目、估計值非精確。修法：終止條件只認清單走完（IG 月窗走完、Threads has_next_page=false），分母只呈現（4.1、4.2）。防再發：所有進度 UI 區分「估計分母」與「完成條件」。

### 12.7 getState 全量熱列效能
症狀：收藏量成長後清單載入變慢。根因：getState 回全部熱列（目前 1,581 列可接受）。修法（未排程）：分頁或虛擬捲動、篩選下推 server。防再發：新增熱欄位前評估體積；冷文永不進 getState。

### 12.8 上一輪紀錄歷史缺口
症狀：狀態卡「上一輪」在新版上線初期無資料、分類改寫數不可得。根因：紀錄機制 v3.4／v2.4 才加入。修法：UI 明示「自某版起累積、此前不可得」。防再發：不可估計補造歷史數字。

### 12.9 totalCount 差額（137）
Threads 收錄 1,581／totalCount 1,718，原因未證實（推測含已刪除／不可見愛心，無原始 API 證據不可斷言）。呈現保留雙數字＋完成語意，不改分母、不宣稱漏抓或沒漏抓。

### 12.10 縮圖待推定義混淆
症狀：網站 pending-thumbnails 一長串被誤讀為同步積壓。根因：混淆未抓／已抓未推／文字待推。修法：三段分開定義與回報（10.3）。防再發：「清空」定義變更需使用者決策，不自行改。

### 12.11 完成宣稱未生產驗證
歷史：空間交付時是空的、全文缺串文續篇、排程停用未察覺、完成時間用剩餘筆數誤估。修法：驗收清單（13.3）逐項在生產表面驗證——有資料、數字抽測正確、排程 enabled＋last run、下一輪例行工作跑完後再確認。測試環境通過≠生產完成，兩者分開陳述。

### 12.12 規格與實作漂移
症狀：規格版號跳號（Threads v3.3→v3.5 缺 v3.4 紀錄）、文件寫的批次與程式不同。修法：每次改版同步升規格版號並寫入驗證結果；發現落差時明示並補齊（如本說明書開頭）。防再發：交付檢查包含「規格檔是否已更新」。

### 12.13 公開站新 slug 色卡
IG 新增 photography／goods-shopping 後，LikeStash 公開站色卡對照可能未補，新分類顯示預設色。屬未閉環項，維運時查證補上（10.1）。

### 12.14 其他已修復小坑
- 回溯完成後撞 429，恢復按鈕曾被藏住：恢復入口任何狀態可見（8.1）。
- 分類切換曾清掉已選標籤：組合篩選互不清除（8.3）。
- LikeStash 單則縮圖重複推送 31 次：needs_thumbnail_upload=false 補寫分支（10.3）。
- 狀態時間曾顯示 UTC：全 UI 台北時間並標示（第 8 章）。

---

## 13. 從零重建步驟與驗收

### 13.1 施工順序（不可跳步）

1. **規格先行**：以本說明書為規格，與使用者確認範圍（IG 起始日期、分類表、速率）後才施工；使用者要求先設計／可行性測試時，不先建空間、不改帳號。
2. **唯讀可行性測試**：驗證帳號連結、日期篩選語意（IG 收藏時間）、清單欄位（縮圖恆空、無精確收藏時間）、媒體理解覆蓋、串文回覆可取、縮圖備援查詢可下載。測試只讀、不寫入，結果寫回規格前提。
3. **建空間骨架**：TypeScript space（React client＋server actions＋Drizzle schema），slug 用 ig-an-ai-xin-zheng-li／threads-an-ai-xin-zheng-li；schema 依第 3 章，種子分類依 3.6。
4. **收集管線**：背景任務指示、save 回寫、upsert 去重、游標狀態機、429 暫停（第 4、5 章）。先手動跑一頁驗證入庫正確，再開排程。
5. **消化佇列**：串文／理解、縮圖管線（第 6 章），方案 A staging。
6. **UI**：第 8 章全功能，含狀態卡、稽核、組合篩選、常用篩選、bulk、回顧、匯出。
7. **搜尋**：FTS5＋LIKE 混合（第 9 章）。
8. **LikeStash 串連**：connector 註冊（Bearer 安全儲存）、verify 唯讀驗證、pilot 小批推送（如各 10 則）核對 watermark，再開 6 小時排程。pilot 授權只涵蓋 pilot，全量同步需使用者另行核准。
9. **排程**：三排程依 11.1 建立，逐一驗證 enabled＋首次 last run。
10. **標籤治理**：canonical 詞彙初始可由首批生成後稽核建立；alias／降級／准入機制先就位，合併整理走 7.2 流程。

### 13.2 檔案與目錄

- 空間本體：`~/workspace/ts-spaces/<slug>/`，含 client/、server/src/actions.ts、server/src/schema.ts、drizzle/ migrations、app.db、blobs/（縮圖）、space.json、DATA-PLAN.md（決策與實測紀錄）。
- 規格文件：IG 於 `~/workspace/goals/ig-liked-posts-organizer/files/ig-liked-space-design/`，Threads 於 `~/workspace/goals/threads-liked-posts-organizer/files/threads-liked-space-spec/`；本說明書為雙空間統一版。
- 排程定義隨 goal 存放；LikeStash connector 於 `~/workspace/custom-connectors/custom.likestash/`。
- 備份 app.db 與空間同目錄（.bak），不可只備份資料庫忘了 blobs（縮圖 bytes 只在 blobs）。

### 13.3 每步驗收清單

- 收集：首頁 50 則入庫、media_id 無重複、分類／摘要／標籤齊全、游標正確推進、人工欄位預設正確。
- 回溯終局：模擬／實際走完後 backfill_done=1；再跑一次最新同步，確認不復活、不重種 cursor（12.1）。
- 429 路徑：模擬 rate_limited 回報，確認狀態 paused_rate_limit、已抓資料保留、tick no-op、UI 恢復按鈕可見、恢復後續跑。
- 消化：串文合併全文正確（抽一則多續篇貼文比對原文）、理解 empty 正確標記、縮圖下載壓縮規格與 metadata 正確、輪播標代表縮圖、missing 顯示色卡。
- 篩選搜尋：多標籤 AND、組合篩選、常用篩選存取、FTS／LIKE 模式切換，筆數與資料庫重算一致。
- bulk：>50 二次確認、星號保護略過數正確。
- LikeStash：verify 200；pilot 推送後 external_push_state watermark 正確、重跑不重推文字、縮圖上傳後 thumbnail_pushed_at 寫入；三段狀態數字分開核對。
- 排程：三排程 enabled、last run 時間與結果正常、tick 錯開整點／半點。
- UI：桌面＋手機寬度實際檢視、空狀態、錯誤狀態、台北時間標示。
- 數字核對：收錄總數、分類分布、佇列數與唯讀查詢一致，才可回報完成。

### 13.4 不可逆操作紅線

- 不刪 app.db、不清 cursor 重抓、不向平台重抓已收錄內容來「修」資料。
- 不改速率／批次／排程頻率（使用者決策）。
- 不覆寫手動分類／手動標籤／使用者狀態。
- 不把密鑰寫入任何檔案或聊天；不請使用者貼密鑰。
- 大整理（標籤合併、分類拆分）未經 dry-run＋使用者核准不可套用。
- 完成狀態、watermark 等終局／進度標記，寫入前先唯讀驗證對側狀態；不可標記完成在會抑制未來必要工作的狀態上。

---

## 14. 附錄

### 14.1 Action 總表

輸入皆以 zod schema 驗證（長度、數量、enum 上限）。呼叫者：UI＝使用者操作、排程＝cron、背景＝agent 背景任務回寫、同步＝LikeStash helper。

**IG 空間**

| Action | 用途 | 呼叫者 |
|---|---|---|
| getState | 全部熱列＋標籤分類計數＋雙來源進度＋digestion 狀態卡＋categoryAudit＋savedFilters＋tagGovernance／otherSplit | UI |
| getItemContent | 單則冷文懶載入 | UI |
| exportMarkdown | 後端產生 Markdown（全部／選取） | UI |
| searchItems | 混合搜尋，回 ID／模式／總數 | UI |
| requestSync | 手動同步（auto 依決策／latest 強制最新） | UI |
| syncTick | 方案 A tick 決策（先套自動歸檔再跑決策） | 排程 |
| setSyncPaused | 手動暫停／恢復（含 429 恢復） | UI |
| saveSyncResult | 背景回寫：入庫合併、推進游標、珍藏對映、理解補齊、429／錯誤結果 | 背景 |
| requestUnderstanding | 手動一批媒體理解（20） | UI |
| requestThumbnails | 手動一批縮圖（30） | UI |
| saveThumbnail | 存一張壓縮縮圖至 blob 並驗證 metadata | 背景 |
| finishThumbnailBatch | 結束縮圖批次：missing／failed／429 暫停 | 背景 |
| thumbnailManifest | 縮圖 metadata 清單 | 同步 |
| listExternalPushQueue | 待推增量列（含冷文、categoryName／Slug，上限 500） | 同步 |
| recordExternalPush | 回寫推送結果至 external_push_state | 同步 |
| updateItem | 單則狀態／已讀／星號／分類／標籤／備註；改分類標籤自動鎖定 | UI |
| bulkUpdateItems | 批次已讀／狀態／分類／加標籤；可略過星號；ID 上限 5,000 | UI |
| updateArchiveSettings | 自動歸檔設定，保存即套用一次 | UI |
| markReviewed | 每日回顧已檢視（14 天冷卻） | UI |
| saveSavedFilter／deleteSavedFilter | 常用篩選存／刪（上限 20） | UI |
| applyTagGovernance | v2.5 一次性標籤處置（冪等、含備份） | 維運（使用者核准後） |
| applyOtherSplitSchemeC | v2.6 方案 C 套用（冪等、含備份） | 維運（使用者核准後） |

**Threads 空間**（同名 action 簽名與 IG 對齊，差異如下）

| Action | 用途 | 呼叫者 |
|---|---|---|
| getState／getItemContent／searchItems／exportMarkdown | 同 IG（getState 含 digestion、categoryAudit、savedFilters、sync 進度） | UI |
| requestSync | 手動同步 | UI |
| backfillTick | 方案 A tick（回溯／最新同步／串文／縮圖擇一） | 排程 |
| setBackfillPaused | 手動暫停／恢復（含 429 恢復） | UI |
| saveLikedPosts | 背景回寫一頁愛心、推進 cursor、fast-skip 進度紀錄、終局判斷 | 背景 |
| requestThreadEnrich | 手動一批串文補齊（50） | UI |
| saveThreadContinuations | 回寫串文合併結果並重寫摘要／分類／標籤 | 背景 |
| requestThumbnails／saveThumbnail／finishThumbnailBatch／thumbnailManifest | 同 IG | UI／背景／同步 |
| listExternalPushQueue／recordExternalPush | 同 IG | 同步 |
| markRead／updateItem／bulkUpdateItems | 已讀與單則／批次更新（與 IG 同簽名別名） | UI |
| updateArchiveSettings／markReviewed／saveSavedFilter／deleteSavedFilter | 同 IG | UI |

### 14.2 Canonical 標籤清單取得方式

canonical 詞彙是活資料（IG 82、Threads 66，2027-01-02），不可把快照抄進程式寫死。取得方式：唯讀查詢 tags 表使用中標籤（item_tags 有指派者）＋app_settings 的 tag_aliases／tag_demoted／tag_canonical_extra；生成端每次餵入當下全部 canonical 詞。跨平台同名對齊 20 個（7.6）；地點詞依 7.3 形式生成、不需預先列舉全部城市。

### 14.3 術語表

- **回溯（backfill）**：由新到舊抓歷史收藏至範圍下限或清單末端。
- **最新同步（latest sync）**：每 6 小時抓最新一頁的增量。
- **消化（digestion）**：回溯後分階段補齊內文（串文／理解）與縮圖的佇列處理。
- **方案 A**：回溯優先、60 分鐘 tick 一次一件事的分階段節奏（第 5 章）。
- **代表縮圖**：備援查詢取得的單張封面圖；輪播只代表其中一張。
- **canonical／alias／降級**：標籤正規詞／變體對照／丟棄詞（第 7 章）。
- **watermark**：external_push_state 記錄的已推送版本標記（10.3）。
- **終局狀態**：一旦到達不可被例行工作重置的狀態（4.3）。

### 14.4 版本歷史重點

**IG**：v1.4 初版（月窗回溯、雙來源）→ v1.6 七項決策（混合搜尋、八分類）→ v1.8 縮圖管線 → v2.0 統一 schema＋external_push_state → v2.1 slug 對齊 → v2.2 方案 A 回溯優先 → v2.3 標籤合併 → v2.4 四項改善（狀態卡／稽核／組合篩選）→ v2.5 標籤再生治理＋其他拆分 dry-run → v2.6 方案 C 十分類 → v2.7 跨平台標籤對齊方案甲。

**Threads**：v2.0 全量回溯＋知識升級 → v2.2 批次操作＋自動歸檔設定 → v2.4 縮圖規格 → v3.0 正規化統一 schema → v3.1 slug／媒體語意／縮圖管線對齊 → v3.2 方案 A 降速＋duplicate fast-skip → v3.3 標籤合併 → v3.4 四項改善（規格檔缺紀錄，本說明書補齊）→ v3.5 跨平台標籤對齊方案甲。

### 14.5 來源與查證說明

本說明書依下列來源撰寫，衝突時以較新版號與實際程式為準：IG 規格 v2.7、Threads 規格 v3.5（缺 v3.4 紀錄已補）、雙空間歷史與對齊紀錄、兩空間 server schema 與 actions 實際程式、LikeStash connector 文件、三排程設定。現況數字為 2027-01-02 快照；標示「推測／未證實」者（totalCount 差額原因、平台額度窗口）不可當事實引用。密鑰值未收錄於本文件。
