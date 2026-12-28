/**
 * 公文命名與批次下載助手 (EDMS Doc Downloader) - 浮動面板與通知元件 (Shadow DOM)
 *
 * 職責：
 * 1. 提供 Shadow DOM 隔離的浮動命名/下載控制面板（支援拖曳、即時微調、勾選下載、單鍵複製）
 * 2. 支援透過 File System Access API 自選電腦任意母資料夾（含 IndexedDB 記憶）並建立子資料夾直接存檔
 * 3. 未選擇母資料夾時自動退回 chrome.downloads（Chrome 預設下載資料夾）雙軌運作
 * 4. 提供剪貼簿複製（含 fallback）與 Toast 動作回饋通知
 * 5. 支援在檔案清單中顯示/隱藏並複製偵測到的下載網址，並自動解包 Editor_LIB_Viewer_File
 */
(() => {
  if (window.__EDMS_DOC_HELPER__) {
    return;
  }

  const HOST_ID = 'edms-doc-helper-host';
  const IDB_NAME = 'edms_doc_downloader_db';
  const IDB_STORE = 'handles';
  const IDB_KEY_PARENT_DIR = 'parentDirHandle';
  const IDB_KEY_PRESETS = 'folderPresets';
  const IDB_KEY_ACTIVE_PRESET = 'activePresetId';
  const IDB_KEY_LAST_DOWNLOAD_DIR = 'lastDownloadDirHandle';
  const IDB_KEY_LAST_DOWNLOAD_META = 'lastDownloadMeta';

  const MIME_EXT_MAP = {
    'application/pdf': '.pdf',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.ms-excel': '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'application/vnd.ms-powerpoint': '.ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
    'application/vnd.oasis.opendocument.text': '.odt',
    'application/vnd.oasis.opendocument.spreadsheet': '.ods',
    'application/vnd.oasis.opendocument.presentation': '.odp',
    'application/zip': '.zip',
    'application/x-zip-compressed': '.zip',
    'application/x-rar-compressed': '.rar',
    'application/vnd.rar': '.rar',
    'application/x-7z-compressed': '.7z',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/tiff': '.tif',
    'image/bmp': '.bmp',
    'text/plain': '.txt',
    'text/csv': '.csv'
  };

  const IGNORED_SERVER_EXTS = new Set([
    '.aspx', '.ashx', '.axd', '.php', '.jsp', '.do', '.html', '.htm', '.bin', '.tmp'
  ]);

  function sanitizeSegment(raw, maxLength = 80) {
    let text = String(raw || '')
      .replace(/[\\/:*?"<>|\r\n\t\x00-\x1f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[. ]+$/g, '');

    if (maxLength && text.length > maxLength) {
      text = text.slice(0, maxLength).replace(/[. ]+$/g, '');
    }
    if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(text)) {
      text = `${text}_doc`;
    }
    return text;
  }

  // ============================================================================
  // 檢視頁解包、HTML 阻擋與檔頭辨識
  // ============================================================================

  function extractContentUrlFromViewerHtml(html, baseUrl) {
    const raw = String(html || '');
    const match =
      raw.match(/"contentUrl"\s*:\s*"([^"]+)"/i) ||
      raw.match(/contentUrl\s*[:=]\s*["']([^"']+)["']/i);
    if (!match) return '';

    const unescaped = match[1].replace(/\\\//g, '/').replace(/&amp;/g, '&').trim();
    if (!unescaped) return '';

    try {
      return new URL(unescaped, baseUrl || window.location.href).href;
    } catch {
      return '';
    }
  }

  function looksLikeHtmlText(text) {
    const head = String(text || '').trimStart().slice(0, 512).toLowerCase();
    return (
      head.startsWith('<!doctype html') ||
      head.startsWith('<html') ||
      head.includes('<form id="form1"') ||
      head.includes('editor_lib_viewer_file') ||
      head.includes('radsplitter_main')
    );
  }

  function detectExtensionByMagicBytes(bytes) {
    if (!bytes || bytes.length < 4) return '';
    // %PDF-
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
      return '.pdf';
    }
    // PK.. (ZIP / DOCX / XLSX / PPTX / ODT)
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
      return '.zip';
    }
    // PNG
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return '.png';
    }
    // JPEG
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return '.jpg';
    }
    // GIF87a / GIF89a
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return '.gif';
    }
    // OLE2 (DOC / XLS / PPT)
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      return '.doc';
    }
    return '';
  }

  async function fetchResolvedFileBuffer(initialUrl) {
    let currentUrl = initialUrl;
    let response = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      response = await fetch(currentUrl, { credentials: 'include' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const contentType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
      if (contentType === 'text/html' || contentType === 'application/xhtml+xml') {
        const htmlText = await response.text();
        const unpackedUrl = extractContentUrlFromViewerHtml(htmlText, response.url || currentUrl);
        if (unpackedUrl && unpackedUrl !== currentUrl) {
          currentUrl = unpackedUrl;
          continue;
        }
        throw new Error(
          looksLikeHtmlText(htmlText)
            ? '伺服器回傳檢視器/登入 HTML 頁面，非實際檔案'
            : '伺服器回傳 HTML 內容'
        );
      }

      const buffer = await response.arrayBuffer();
      const headBytes = new Uint8Array(buffer.slice(0, 512));
      const headText = new TextDecoder('utf-8', { fatal: false }).decode(headBytes);
      const magicExt = detectExtensionByMagicBytes(headBytes);

      if (!magicExt && looksLikeHtmlText(headText)) {
        const fullText = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
        const unpackedUrl = extractContentUrlFromViewerHtml(fullText, response.url || currentUrl);
        if (unpackedUrl && unpackedUrl !== currentUrl) {
          currentUrl = unpackedUrl;
          continue;
        }
        throw new Error('檔案內容為 HTML 網頁，已中止寫檔');
      }

      return { response, buffer, magicExt };
    }

    throw new Error('檢視器解包次數超過上限');
  }

  // ============================================================================
  // IndexedDB 儲存母資料夾 FileSystemDirectoryHandle
  // ============================================================================

  function openHandleDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openHandleDb();
      const val = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return val;
    } catch {
      return null;
    }
  }

  async function idbPut(key, value) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      console.warn('[EDMS] 寫入 IndexedDB 失敗:', key, err);
    }
  }

  async function idbDelete(key) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // ignore
    }
  }

  async function loadFolderConfig() {
    let presets = await idbGet(IDB_KEY_PRESETS);
    let activePresetId = await idbGet(IDB_KEY_ACTIVE_PRESET);

    if (!Array.isArray(presets)) {
      presets = [];
      // 相容舊版單一母資料夾記憶，自動遷移為第一組常用資料夾
      const legacyHandle = await idbGet(IDB_KEY_PARENT_DIR);
      if (legacyHandle) {
        const migratedId = `preset_${Date.now()}`;
        presets.push({
          id: migratedId,
          label: legacyHandle.name || '常用資料夾 1',
          handle: legacyHandle,
          addedAt: Date.now()
        });
        activePresetId = migratedId;
        await idbPut(IDB_KEY_PRESETS, presets);
        await idbPut(IDB_KEY_ACTIVE_PRESET, activePresetId);
      }
    }

    if (activePresetId && !presets.some((p) => p.id === activePresetId)) {
      activePresetId = null;
    }

    return { presets, activePresetId };
  }

  async function saveFolderConfig(presets, activePresetId) {
    await idbPut(IDB_KEY_PRESETS, presets);
    if (activePresetId) {
      await idbPut(IDB_KEY_ACTIVE_PRESET, activePresetId);
    } else {
      await idbDelete(IDB_KEY_ACTIVE_PRESET);
    }
  }

  async function saveLastDownloadRecord(record) {
    if (!record) return;
    const meta = {
      mode: record.mode,
      displayPath: record.displayPath || '',
      downloadId: typeof record.downloadId === 'number' ? record.downloadId : null,
      filePath: record.filePath || '',
      dirPath: record.dirPath || '',
      updatedAt: Date.now()
    };
    await idbPut(IDB_KEY_LAST_DOWNLOAD_META, meta);
    if (record.mode === 'fsa' && record.targetDirHandle) {
      await idbPut(IDB_KEY_LAST_DOWNLOAD_DIR, record.targetDirHandle);
    } else {
      await idbDelete(IDB_KEY_LAST_DOWNLOAD_DIR);
    }
  }

  async function loadLastDownloadRecord() {
    const meta = await idbGet(IDB_KEY_LAST_DOWNLOAD_META);
    if (!meta || !meta.mode) return null;
    if (meta.mode === 'fsa') {
      const targetDirHandle = await idbGet(IDB_KEY_LAST_DOWNLOAD_DIR);
      if (!targetDirHandle) return null;
      return { ...meta, targetDirHandle };
    }
    return meta;
  }

  // ============================================================================
  // 回應標頭副檔名解析與直接寫入本機資料夾
  // ============================================================================

  function extractFilenameFromDisposition(disposition) {
    if (!disposition) return '';
    const utf8Match = disposition.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/i);
    if (utf8Match) {
      try {
        return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
      } catch {
        return utf8Match[1].trim();
      }
    }
    const plainMatch = disposition.match(/filename\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\r\n]+))/i);
    if (plainMatch) {
      return (plainMatch[1] || plainMatch[2] || plainMatch[3] || '').trim();
    }
    return '';
  }

  function resolveExtensionFromResponse(response, fallbackExt, magicExt = '') {
    const disposition = response.headers.get('Content-Disposition') || '';
    const serverName = extractFilenameFromDisposition(disposition);

    const nameMatch = serverName.match(/(\.[a-zA-Z0-9]{1,8})$/);
    if (nameMatch) {
      const ext = nameMatch[1].toLowerCase();
      if (!IGNORED_SERVER_EXTS.has(ext)) {
        return ext;
      }
    }

    const contentType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (contentType && MIME_EXT_MAP[contentType]) {
      return MIME_EXT_MAP[contentType];
    }

    if (magicExt) {
      if (magicExt === '.zip' && /^\.(docx|xlsx|pptx|odt|ods|odp)$/i.test(fallbackExt || '')) {
        return fallbackExt.toLowerCase();
      }
      if (magicExt === '.doc' && /^\.(xls|ppt)$/i.test(fallbackExt || '')) {
        return fallbackExt.toLowerCase();
      }
      return magicExt;
    }

    if (fallbackExt && /^\.[a-zA-Z0-9]{1,8}$/.test(fallbackExt)) {
      return fallbackExt.toLowerCase();
    }
    return '.pdf';
  }

  async function getUniqueFileHandle(dirHandle, baseName, ext) {
    let candidate = `${baseName}${ext}`;
    let counter = 1;
    while (counter <= 99) {
      try {
        await dirHandle.getFileHandle(candidate, { create: false });
        candidate = `${baseName} (${counter})${ext}`;
        counter += 1;
      } catch (err) {
        if (err?.name === 'NotFoundError') {
          break;
        }
        throw err;
      }
    }
    return dirHandle.getFileHandle(candidate, { create: true });
  }

  async function ensureDirWritePermission(dirHandle) {
    const opts = { mode: 'readwrite' };
    if ((await dirHandle.queryPermission(opts)) === 'granted') {
      return true;
    }
    return (await dirHandle.requestPermission(opts)) === 'granted';
  }

  async function downloadDirectToParentDir(parentDirHandle, folderName, useSubfolder, items, onProgress) {
    const hasPerm = await ensureDirWritePermission(parentDirHandle);
    if (!hasPerm) {
      throw new Error('未取得資料夾寫入權限，請重新授權或更換母資料夾');
    }

    let targetDir = parentDirHandle;
    const safeFolder = sanitizeSegment(folderName, 80);
    if (useSubfolder && safeFolder) {
      targetDir = await parentDirHandle.getDirectoryHandle(safeFolder, { create: true });
    }

    let successCount = 0;
    let failedCount = 0;
    const errors = [];

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (onProgress) onProgress(i + 1, items.length);

      try {
        const { response, buffer, magicExt } = await fetchResolvedFileBuffer(item.url);
        const ext = resolveExtensionFromResponse(response, item.fallbackExt, magicExt);
        const safeBase = sanitizeSegment(item.baseName, 110) || `document_${i + 1}`;
        const fileHandle = await getUniqueFileHandle(targetDir, safeBase, ext);
        const writable = await fileHandle.createWritable();

        await writable.write(buffer);
        await writable.close();
        successCount += 1;
      } catch (err) {
        console.error('[EDMS] 直接寫入檔案失敗:', item.url, err);
        errors.push(`${item.baseName || `檔案${i + 1}`}：${err?.message || '未知錯誤'}`);
        failedCount += 1;
      }
    }

    return {
      successCount,
      failedCount,
      errors,
      targetDirHandle: targetDir,
      displayPath: useSubfolder && safeFolder
        ? `${parentDirHandle.name}/${safeFolder}`
        : parentDirHandle.name
    };
  }

  // ============================================================================
  // Shadow DOM UI 與 Toast
  // ============================================================================

  function ensureShadowRoot() {
    let host = document.getElementById(HOST_ID);
    if (host && host.shadowRoot) {
      return host.shadowRoot;
    }

    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;';
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; font-family: "Microsoft JhengHei", "Noto Sans TC", -apple-system, BlinkMacSystemFont, sans-serif; }
      .toast-stack {
        position: fixed;
        top: 18px;
        right: 18px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        pointer-events: none;
        z-index: 20;
      }
      .toast {
        pointer-events: auto;
        max-width: 420px;
        padding: 10px 14px;
        border-radius: 10px;
        font-size: 13px;
        line-height: 1.45;
        color: #fff;
        background: #1e293b;
        box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
        border-left: 4px solid #38bdf8;
        word-break: break-all;
        animation: fadeIn 0.18s ease-out;
      }
      .toast.success { border-left-color: #22c55e; }
      .toast.error { border-left-color: #ef4444; }
      @keyframes fadeIn {
        from { opacity: 0; transform: translateY(-6px); }
        to { opacity: 1; transform: translateY(0); }
      }

      .panel {
        position: fixed;
        top: 20px;
        right: 20px;
        width: 520px;
        max-width: calc(100vw - 32px);
        max-height: calc(100vh - 40px);
        display: flex;
        flex-direction: column;
        background: #ffffff;
        color: #0f172a;
        border-radius: 14px;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.28), 0 0 0 1px rgba(15, 23, 42, 0.08);
        pointer-events: auto;
        overflow: hidden;
        z-index: 10;
      }
      .panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        background: linear-gradient(135deg, #0f4c81, #1565c0);
        color: #fff;
        cursor: move;
        user-select: none;
      }
      .panel-title {
        font-size: 14px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .close-btn {
        background: rgba(255, 255, 255, 0.16);
        color: #fff;
        border: none;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        font-size: 16px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .close-btn:hover { background: rgba(255, 255, 255, 0.28); }

      .panel-body {
        padding: 13px 16px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .section {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .section-title {
        font-size: 12px;
        font-weight: 700;
        color: #334155;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: 125px 1fr;
        gap: 8px;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .field label {
        font-size: 11px;
        font-weight: 600;
        color: #475569;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .badge-muted {
        font-weight: 500;
        color: #64748b;
        font-size: 10px;
      }
      input[type="text"] {
        width: 100%;
        padding: 7px 9px;
        border: 1px solid #cbd5e1;
        border-radius: 7px;
        font-size: 13px;
        color: #0f172a;
        background: #fff;
        outline: none;
      }
      input[type="text"]:focus {
        border-color: #2563eb;
        box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
      }

      .inline-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .link-btn {
        background: none;
        border: none;
        color: #2563eb;
        font-size: 11px;
        cursor: pointer;
        padding: 0;
        text-decoration: underline;
      }
      .link-btn:hover { color: #1d4ed8; }
      .link-btn.danger { color: #dc2626; }
      .link-btn.danger:hover { color: #b91c1c; }

      .preview-row {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 6px 8px;
      }
      .preview-label {
        font-size: 11px;
        font-weight: 700;
        color: #475569;
        min-width: 64px;
        flex-shrink: 0;
      }
      .preview-value {
        font-size: 12px;
        color: #0f172a;
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .btn-sm {
        padding: 4px 9px;
        font-size: 11px;
        font-weight: 600;
        border-radius: 6px;
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #1e293b;
        cursor: pointer;
        flex-shrink: 0;
      }
      .btn-sm:hover { background: #f1f5f9; border-color: #94a3b8; }
      .btn-sm.accent {
        border-color: #93c5fd;
        background: #eff6ff;
        color: #1d4ed8;
      }
      .btn-sm.accent:hover { background: #dbeafe; }

      .dir-box {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #fff;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 7px 9px;
      }
      .dir-box.custom {
        border-color: #93c5fd;
        background: #f0f9ff;
      }
      .dir-path {
        flex: 1;
        font-size: 12px;
        color: #0f172a;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .dir-subnote {
        font-size: 11px;
        color: #64748b;
        line-height: 1.4;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .perm-badge {
        font-size: 10px;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .perm-badge.granted {
        background: #dcfce7;
        color: #15803d;
      }
      .perm-badge.prompt {
        background: #fef3c7;
        color: #b45309;
      }
      .preset-list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .preset-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 8px;
        border-radius: 999px;
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #334155;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        max-width: 100%;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .preset-chip:hover {
        background: #f1f5f9;
        border-color: #94a3b8;
      }
      .preset-chip.active {
        background: #eff6ff;
        border-color: #2563eb;
        color: #1d4ed8;
      }
      .preset-chip.temp {
        border-style: dashed;
      }
      .preset-chip.temp.active {
        background: #fefce8;
        border-color: #ca8a04;
        color: #854d0e;
      }
      .preset-chip-label {
        max-width: 150px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .chip-icon-btn {
        border: none;
        background: transparent;
        color: #64748b;
        font-size: 11px;
        line-height: 1;
        padding: 1px 3px;
        border-radius: 4px;
        cursor: pointer;
      }
      .chip-icon-btn:hover {
        background: rgba(15, 23, 42, 0.08);
        color: #0f172a;
      }
      .chip-icon-btn.del:hover {
        background: #fee2e2;
        color: #dc2626;
      }
      .preset-rename-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        background: #fff;
        border: 1px solid #93c5fd;
        border-radius: 8px;
        padding: 5px 7px;
      }
      .preset-rename-bar input[type="text"] {
        flex: 1;
        font-size: 12px;
        padding: 4px 7px;
      }
      .native-hint-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-radius: 7px;
        padding: 5px 8px;
        font-size: 11px;
        color: #92400e;
        line-height: 1.4;
      }

      .file-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: #334155;
      }
      .checkbox-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
        user-select: none;
      }
      .file-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 220px;
        overflow-y: auto;
      }
      .file-item-wrap {
        display: flex;
        flex-direction: column;
        gap: 5px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 6px 8px;
      }
      .file-item {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .file-url-row {
        display: flex;
        align-items: center;
        gap: 6px;
        padding-left: 22px;
        font-size: 11px;
        color: #475569;
      }
      .file-url-text {
        flex: 1;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        color: #0f172a;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 5px;
        padding: 3px 6px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        user-select: all;
      }
      .tag {
        font-size: 10px;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .tag-main { background: #dbeafe; color: #1d4ed8; }
      .tag-att { background: #dcfce7; color: #15803d; }
      .file-name-input {
        flex: 1;
        font-size: 12px !important;
        padding: 4px 7px !important;
      }
      .ext-hint {
        font-size: 11px;
        color: #64748b;
        flex-shrink: 0;
      }
      .empty-hint {
        font-size: 12px;
        color: #64748b;
        padding: 8px;
        text-align: center;
        background: #fff;
        border: 1px dashed #cbd5e1;
        border-radius: 8px;
      }

      .panel-footer {
        padding: 11px 16px;
        border-top: 1px solid #e2e8f0;
        background: #f8fafc;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .footer-note {
        font-size: 11px;
        color: #64748b;
      }
      .footer-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .btn-secondary {
        padding: 8px 12px;
        font-size: 12px;
        font-weight: 600;
        border: 1px solid #93c5fd;
        border-radius: 8px;
        background: #eff6ff;
        color: #1d4ed8;
        cursor: pointer;
        flex-shrink: 0;
      }
      .btn-secondary:hover { background: #dbeafe; }
      .btn-secondary:disabled { opacity: 0.5; cursor: not-allowed; }
      .btn-primary {
        padding: 8px 16px;
        font-size: 13px;
        font-weight: 700;
        border: none;
        border-radius: 8px;
        background: #1565c0;
        color: #fff;
        cursor: pointer;
        flex-shrink: 0;
      }
      .btn-primary:hover { background: #0f4c81; }
      .btn-primary:disabled { background: #94a3b8; cursor: not-allowed; }
    `;
    shadow.appendChild(style);

    const toastStack = document.createElement('div');
    toastStack.className = 'toast-stack';
    shadow.appendChild(toastStack);

    return shadow;
  }

  function showToast(message, type = 'info') {
    const shadow = ensureShadowRoot();
    const stack = shadow.querySelector('.toast-stack');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    stack.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.25s ease';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 260);
    }, 3000);
  }

  async function copyText(text, successMsg) {
    const value = String(text || '');
    if (!value) {
      showToast('沒有可複製的文字內容', 'error');
      return false;
    }

    try {
      await navigator.clipboard.writeText(value);
      showToast(successMsg || `已複製：${value}`, 'success');
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) {
          showToast(successMsg || `已複製：${value}`, 'success');
          return true;
        }
      } catch {
        // ignore
      }
      showToast('複製失敗，請點選頁面後重試', 'error');
      return false;
    }
  }

  let activePanelCleanup = null;

  function enableDrag(panel, handle) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;

    const onMouseDown = (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      originLeft = rect.left;
      originTop = rect.top;
      panel.style.right = 'auto';
      panel.style.left = `${originLeft}px`;
      panel.style.top = `${originTop}px`;
    };

    const onMouseMove = (e) => {
      if (!dragging) return;
      const nextLeft = Math.max(8, Math.min(window.innerWidth - 100, originLeft + (e.clientX - startX)));
      const nextTop = Math.max(8, Math.min(window.innerHeight - 60, originTop + (e.clientY - startY)));
      panel.style.left = `${nextLeft}px`;
      panel.style.top = `${nextTop}px`;
    };

    const onMouseUp = () => {
      dragging = false;
    };

    handle.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      handle.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }

  function openPanel(data) {
    const shadow = ensureShadowRoot();
    if (activePanelCleanup) {
      activePanelCleanup();
      activePanelCleanup = null;
    }
    const existing = shadow.querySelector('.panel');
    if (existing) existing.remove();

    const state = {
      rocDate: data.rocDate || '',
      docNumber: data.docNumber || '',
      summary: data.summary || '',
      originalSummary: data.summary || '',
      fullSubject: data.fullSubject || '',
      useSubfolder: true,
      showUrls: true,
      folderPresets: [],
      activePresetId: null,
      tempDir: null,
      editingPresetId: null,
      lastDownload: null,
      nativeHost: {
        checked: false,
        available: false,
        version: '',
        extensionId: ''
      },
      files: (data.files || []).map((f) => ({
        ...f,
        selected: f.selected !== false,
        customBaseName: null
      }))
    };

    const panel = document.createElement('div');
    panel.className = 'panel';

    const header = document.createElement('div');
    header.className = 'panel-header';

    const title = document.createElement('div');
    title.className = 'panel-title';
    title.textContent = '公文命名與批次下載助手';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-btn';
    closeBtn.type = 'button';
    closeBtn.title = '關閉 (Esc)';
    closeBtn.textContent = '×';

    header.append(title, closeBtn);
    const cleanupDrag = enableDrag(panel, header);

    const body = document.createElement('div');
    body.className = 'panel-body';

    const secFields = document.createElement('div');
    secFields.className = 'section';

    const secFieldsTitle = document.createElement('div');
    secFieldsTitle.className = 'section-title';
    secFieldsTitle.textContent = '1. 公文資訊（可即時微調）';
    secFields.appendChild(secFieldsTitle);

    const grid2 = document.createElement('div');
    grid2.className = 'grid-2';

    const dateField = document.createElement('div');
    dateField.className = 'field';
    const dateLabel = document.createElement('label');
    dateLabel.textContent = '發文日期 ';
    const dateBadge = document.createElement('span');
    dateBadge.className = 'badge-muted';
    dateBadge.textContent = data.dateSource || '';
    dateLabel.appendChild(dateBadge);
    const dateInput = document.createElement('input');
    dateInput.type = 'text';
    dateInput.value = state.rocDate;
    dateInput.placeholder = '如 1151214';
    dateField.append(dateLabel, dateInput);

    const numField = document.createElement('div');
    numField.className = 'field';
    const numLabel = document.createElement('label');
    numLabel.textContent = '發文字號 ';
    const numBadge = document.createElement('span');
    numBadge.className = 'badge-muted';
    numBadge.textContent = data.docNumberSource || '';
    numLabel.appendChild(numBadge);
    const numInput = document.createElement('input');
    numInput.type = 'text';
    numInput.value = state.docNumber;
    numInput.placeholder = '如 北市水保技字第1151218200號';
    numField.append(numLabel, numInput);

    grid2.append(dateField, numField);
    secFields.appendChild(grid2);

    const sumField = document.createElement('div');
    sumField.className = 'field';
    const sumLabelRow = document.createElement('label');
    const sumLabelText = document.createElement('span');
    sumLabelText.textContent = '內容摘要';
    const sumActions = document.createElement('span');
    sumActions.className = 'inline-actions';

    if (state.fullSubject) {
      const fullBtn = document.createElement('button');
      fullBtn.type = 'button';
      fullBtn.className = 'link-btn';
      fullBtn.textContent = '套用完整主旨';
      fullBtn.addEventListener('click', () => {
        state.summary = sanitizeSegment(state.fullSubject, 80);
        sumInput.value = state.summary;
        refreshAll();
      });

      const shortBtn = document.createElement('button');
      shortBtn.type = 'button';
      shortBtn.className = 'link-btn';
      shortBtn.textContent = '精簡摘要';
      shortBtn.addEventListener('click', () => {
        state.summary = state.originalSummary;
        sumInput.value = state.summary;
        refreshAll();
      });
      sumActions.append(shortBtn, fullBtn);
    }
    sumLabelRow.append(sumLabelText, sumActions);

    const sumInput = document.createElement('input');
    sumInput.type = 'text';
    sumInput.value = state.summary;
    sumInput.placeholder = '輸入簡短摘要';
    sumField.append(sumLabelRow, sumInput);
    secFields.appendChild(sumField);

    const secPreview = document.createElement('div');
    secPreview.className = 'section';

    const secPreviewTitle = document.createElement('div');
    secPreviewTitle.className = 'section-title';
    const secPreviewTitleText = document.createElement('span');
    secPreviewTitleText.textContent = '2. 命名預覽與快速複製';
    const copyAllAttBtn = document.createElement('button');
    copyAllAttBtn.type = 'button';
    copyAllAttBtn.className = 'btn-sm';
    copyAllAttBtn.textContent = '複製全部附件名';
    secPreviewTitle.append(secPreviewTitleText, copyAllAttBtn);
    secPreview.appendChild(secPreviewTitle);

    const folderRow = document.createElement('div');
    folderRow.className = 'preview-row';
    const folderLbl = document.createElement('span');
    folderLbl.className = 'preview-label';
    folderLbl.textContent = '資料夾名';
    const folderVal = document.createElement('span');
    folderVal.className = 'preview-value';
    const folderCopyBtn = document.createElement('button');
    folderCopyBtn.type = 'button';
    folderCopyBtn.className = 'btn-sm';
    folderCopyBtn.textContent = '複製';
    folderRow.append(folderLbl, folderVal, folderCopyBtn);

    const docRow = document.createElement('div');
    docRow.className = 'preview-row';
    const docLbl = document.createElement('span');
    docLbl.className = 'preview-label';
    docLbl.textContent = '本文檔名';
    const docVal = document.createElement('span');
    docVal.className = 'preview-value';
    const docCopyBtn = document.createElement('button');
    docCopyBtn.type = 'button';
    docCopyBtn.className = 'btn-sm';
    docCopyBtn.textContent = '複製';
    docRow.append(docLbl, docVal, docCopyBtn);

    secPreview.append(folderRow, docRow);

    const secTargetDir = document.createElement('div');
    secTargetDir.className = 'section';

    const secDirTitle = document.createElement('div');
    secDirTitle.className = 'section-title';
    const secDirTitleText = document.createElement('span');
    secDirTitleText.textContent = '3. 儲存母資料夾';
    const secDirActions = document.createElement('div');
    secDirActions.className = 'inline-actions';
    const pickTempDirBtn = document.createElement('button');
    pickTempDirBtn.type = 'button';
    pickTempDirBtn.className = 'btn-sm';
    pickTempDirBtn.title = '單次選擇任意母資料夾（不加入常用清單）';
    pickTempDirBtn.textContent = '臨時選擇';
    const addPresetBtn = document.createElement('button');
    addPresetBtn.type = 'button';
    addPresetBtn.className = 'btn-sm accent';
    addPresetBtn.title = '選擇並儲存為常用母資料夾';
    addPresetBtn.textContent = '新增常用';
    secDirActions.append(pickTempDirBtn, addPresetBtn);
    secDirTitle.append(secDirTitleText, secDirActions);
    secTargetDir.appendChild(secDirTitle);

    const presetListEl = document.createElement('div');
    presetListEl.className = 'preset-list';

    const renameBar = document.createElement('div');
    renameBar.className = 'preset-rename-bar';
    renameBar.style.display = 'none';
    const renameInput = document.createElement('input');
    renameInput.type = 'text';
    renameInput.placeholder = '輸入常用資料夾顯示名稱（如：水土保持、共用槽）';
    const renameSaveBtn = document.createElement('button');
    renameSaveBtn.type = 'button';
    renameSaveBtn.className = 'btn-sm accent';
    renameSaveBtn.textContent = '儲存';
    const renameCancelBtn = document.createElement('button');
    renameCancelBtn.type = 'button';
    renameCancelBtn.className = 'btn-sm';
    renameCancelBtn.textContent = '取消';
    renameBar.append(renameInput, renameSaveBtn, renameCancelBtn);

    const dirSubnote = document.createElement('div');
    dirSubnote.className = 'dir-subnote';
    const dirSubnoteText = document.createElement('span');
    dirSubnoteText.textContent = '存檔路徑：Chrome 預設下載';
    const permBadge = document.createElement('span');
    permBadge.className = 'perm-badge';
    permBadge.style.display = 'none';
    dirSubnote.append(dirSubnoteText, permBadge);

    const nativeHintBar = document.createElement('div');
    nativeHintBar.className = 'native-hint-bar';
    nativeHintBar.style.display = 'none';
    const nativeHintText = document.createElement('span');
    nativeHintText.textContent = '安裝 native-host\\install.bat 後，自選資料夾即可直接開啟檔案總管定位';
    const copyExtIdBtn = document.createElement('button');
    copyExtIdBtn.type = 'button';
    copyExtIdBtn.className = 'btn-sm';
    copyExtIdBtn.textContent = '複製套件 ID';
    copyExtIdBtn.addEventListener('click', () => {
      copyText(state.nativeHost.extensionId, `已複製套件 ID：${state.nativeHost.extensionId}`);
    });
    nativeHintBar.append(nativeHintText, copyExtIdBtn);

    secTargetDir.append(presetListEl, renameBar, dirSubnote, nativeHintBar);

    const secFiles = document.createElement('div');
    secFiles.className = 'section';

    const secFilesTitle = document.createElement('div');
    secFilesTitle.className = 'section-title';
    secFilesTitle.textContent = `4. 檔案清單（偵測到 ${state.files.length} 個可下載檔案）`;
    secFiles.appendChild(secFilesTitle);

    const toolbar = document.createElement('div');
    toolbar.className = 'file-toolbar';

    const subLbl = document.createElement('label');
    subLbl.className = 'checkbox-label';
    const subChk = document.createElement('input');
    subChk.type = 'checkbox';
    subChk.checked = state.useSubfolder;
    subChk.addEventListener('change', () => {
      state.useSubfolder = subChk.checked;
      updateDirDisplay();
    });
    const subSpan = document.createElement('span');
    subSpan.textContent = '自動建立「日期_摘要」子資料夾';
    subLbl.append(subChk, subSpan);

    const toolbarActions = document.createElement('div');
    toolbarActions.className = 'inline-actions';

    const showUrlBtn = document.createElement('button');
    showUrlBtn.type = 'button';
    showUrlBtn.className = 'link-btn';
    showUrlBtn.textContent = state.showUrls ? '隱藏網址' : '顯示網址';
    showUrlBtn.addEventListener('click', () => {
      state.showUrls = !state.showUrls;
      showUrlBtn.textContent = state.showUrls ? '隱藏網址' : '顯示網址';
      renderFileList();
    });

    const copyAllUrlsBtn = document.createElement('button');
    copyAllUrlsBtn.type = 'button';
    copyAllUrlsBtn.className = 'link-btn';
    copyAllUrlsBtn.textContent = '複製全部網址';
    copyAllUrlsBtn.addEventListener('click', () => {
      const lines = state.files.map((f, i) => {
        const rawPart = f.rawFilename ? ` (attr: ${f.rawFilename})` : '';
        return `${f.label || `檔案${i + 1}`}: ${f.url || '(無)'}${rawPart}`;
      });
      copyText(lines.join('\n'), `已複製 ${lines.length} 筆網址`);
    });

    const toggleAllBtn = document.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.className = 'link-btn';
    toggleAllBtn.textContent = '全選 / 取消';
    toggleAllBtn.addEventListener('click', () => {
      const allSelected = state.files.every((f) => f.selected);
      state.files.forEach((f) => {
        f.selected = !allSelected;
      });
      renderFileList();
      updateDownloadButton();
    });

    toolbarActions.append(showUrlBtn, copyAllUrlsBtn, toggleAllBtn);
    toolbar.append(subLbl, toolbarActions);
    secFiles.appendChild(toolbar);

    const fileListEl = document.createElement('div');
    fileListEl.className = 'file-list';
    secFiles.appendChild(fileListEl);

    body.append(secFields, secPreview, secTargetDir, secFiles);

    const footer = document.createElement('div');
    footer.className = 'panel-footer';
    const footerNote = document.createElement('div');
    footerNote.className = 'footer-note';
    footerNote.textContent = '自動解包檢視頁並保留原檔名/副檔名';

    const footerActions = document.createElement('div');
    footerActions.className = 'footer-actions';

    const openFolderBtn = document.createElement('button');
    openFolderBtn.type = 'button';
    openFolderBtn.className = 'btn-secondary';
    openFolderBtn.textContent = '開啟下載位置';
    openFolderBtn.style.display = 'none';

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'btn-primary';

    footerActions.append(openFolderBtn, downloadBtn);
    footer.append(footerNote, footerActions);

    panel.append(header, body, footer);
    shadow.appendChild(panel);

    function getFolderName() {
      const d = sanitizeSegment(state.rocDate, 12) || '日期';
      const s = sanitizeSegment(state.summary, 60) || '內容摘要';
      return `${d}_${s}`;
    }

    function getMainDocBaseName() {
      const d = sanitizeSegment(state.rocDate, 12) || '日期';
      const n = sanitizeSegment(state.docNumber, 50) || '文號';
      const s = sanitizeSegment(state.summary, 60) || '內容摘要';
      return `${d}_${n}_${s}`;
    }

    function getDefaultFileBaseName(file, attachSeq) {
      if (file.kind === 'main') {
        return getMainDocBaseName();
      }
      const d = sanitizeSegment(state.rocDate, 12) || '日期';
      const n = sanitizeSegment(state.docNumber, 50) || '文號';
      const tag = sanitizeSegment(file.attachTag || `附件${attachSeq}`, 30);
      return `${d}_${n}_${tag}`;
    }

    function getEffectiveFileBaseName(file, attachSeq) {
      return file.customBaseName !== null
        ? file.customBaseName
        : getDefaultFileBaseName(file, attachSeq);
    }

    function getActiveDirTarget() {
      if (state.activePresetId === '__temp__' && state.tempDir) {
        return {
          id: '__temp__',
          label: state.tempDir.name || '臨時資料夾',
          nativePath: state.tempDir.nativePath || '',
          handle: state.tempDir.handle || null,
          isTemp: true
        };
      }
      if (!state.activePresetId) return null;
      return state.folderPresets.find((p) => p.id === state.activePresetId) || null;
    }

    function updateOpenFolderButton() {
      if (state.lastDownload) {
        openFolderBtn.style.display = 'inline-block';
        openFolderBtn.title = state.lastDownload.displayPath
          ? `開啟上次下載位置：${state.lastDownload.displayPath}`
          : '開啟上次下載位置';
      } else {
        openFolderBtn.style.display = 'none';
      }
    }

    function renderPresetList() {
      presetListEl.innerHTML = '';

      const defaultChip = document.createElement('div');
      defaultChip.className = `preset-chip${state.activePresetId === null ? ' active' : ''}`;
      defaultChip.title = '使用 Chrome 預設下載資料夾（可一鍵開啟檔案總管定位）';
      const defaultLbl = document.createElement('span');
      defaultLbl.className = 'preset-chip-label';
      defaultLbl.textContent = 'Chrome 預設下載';
      defaultChip.appendChild(defaultLbl);
      defaultChip.addEventListener('click', async () => {
        state.activePresetId = null;
        state.editingPresetId = null;
        renameBar.style.display = 'none';
        await saveFolderConfig(state.folderPresets, null);
        renderPresetList();
        updateDirDisplay();
      });
      presetListEl.appendChild(defaultChip);

      if (state.tempDir) {
        const isTempActive = state.activePresetId === '__temp__';
        const tempChip = document.createElement('div');
        tempChip.className = `preset-chip temp${isTempActive ? ' active' : ''}`;
        tempChip.title = state.tempDir.nativePath
          ? `臨時選擇資料夾：${state.tempDir.nativePath}（不會自動存成常用）`
          : `臨時選擇資料夾：${state.tempDir.name}（不會自動存成常用）`;

        const tempLbl = document.createElement('span');
        tempLbl.className = 'preset-chip-label';
        tempLbl.textContent = `臨時：${state.tempDir.name}`;
        tempChip.appendChild(tempLbl);

        const promoteBtn = document.createElement('button');
        promoteBtn.type = 'button';
        promoteBtn.className = 'chip-icon-btn';
        promoteBtn.title = '存為常用資料夾';
        promoteBtn.textContent = '存常用';
        promoteBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const temp = state.tempDir;
          if (!temp) return;
          let existing = null;
          for (const p of state.folderPresets) {
            try {
              if (temp.nativePath && p.nativePath) {
                if (p.nativePath.toLowerCase() === temp.nativePath.toLowerCase()) {
                  existing = p;
                  break;
                }
              } else if (temp.handle && p.handle && (await p.handle.isSameEntry(temp.handle))) {
                existing = p;
                break;
              }
            } catch {
              // ignore
            }
          }
          if (existing) {
            if (temp.nativePath) existing.nativePath = temp.nativePath;
            if (temp.handle) existing.handle = temp.handle;
            state.activePresetId = existing.id;
            state.tempDir = null;
            await saveFolderConfig(state.folderPresets, state.activePresetId);
            renderPresetList();
            updateDirDisplay();
            showToast(`此資料夾已在常用清單中，已切換至「${existing.label}」`, 'info');
            return;
          }
          const newPreset = {
            id: `preset_${Date.now()}`,
            label: temp.name || `資料夾 ${state.folderPresets.length + 1}`,
            nativePath: temp.nativePath || '',
            handle: temp.handle || null,
            addedAt: Date.now()
          };
          state.folderPresets.push(newPreset);
          state.activePresetId = newPreset.id;
          state.tempDir = null;
          await saveFolderConfig(state.folderPresets, state.activePresetId);
          renderPresetList();
          updateDirDisplay();
          showToast(`已將「${newPreset.label}」加入常用資料夾`, 'success');
        });

        const clearTempBtn = document.createElement('button');
        clearTempBtn.type = 'button';
        clearTempBtn.className = 'chip-icon-btn del';
        clearTempBtn.title = '清除臨時資料夾';
        clearTempBtn.textContent = '×';
        clearTempBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.tempDir = null;
          if (state.activePresetId === '__temp__') {
            state.activePresetId = null;
          }
          renderPresetList();
          updateDirDisplay();
        });

        tempChip.append(promoteBtn, clearTempBtn);
        tempChip.addEventListener('click', () => {
          state.activePresetId = '__temp__';
          renderPresetList();
          updateDirDisplay();
        });
        presetListEl.appendChild(tempChip);
      }

      state.folderPresets.forEach((preset) => {
        const isActive = preset.id === state.activePresetId;
        const chip = document.createElement('div');
        chip.className = `preset-chip${isActive ? ' active' : ''}`;
        chip.title = preset.nativePath
          ? `本機路徑：${preset.nativePath}`
          : `實際資料夾：${preset.handle?.name || preset.label}`;

        const lbl = document.createElement('span');
        lbl.className = 'preset-chip-label';
        lbl.textContent = preset.label;
        chip.appendChild(lbl);

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'chip-icon-btn';
        editBtn.title = '重新命名顯示標籤';
        editBtn.textContent = '改名';
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.editingPresetId = preset.id;
          renameInput.value = preset.label;
          renameBar.style.display = 'flex';
          renameInput.focus();
          renameInput.select();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'chip-icon-btn del';
        delBtn.title = '移除此常用資料夾';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          state.folderPresets = state.folderPresets.filter((p) => p.id !== preset.id);
          if (state.activePresetId === preset.id) {
            state.activePresetId = null;
          }
          if (state.editingPresetId === preset.id) {
            state.editingPresetId = null;
            renameBar.style.display = 'none';
          }
          await saveFolderConfig(state.folderPresets, state.activePresetId);
          renderPresetList();
          updateDirDisplay();
          showToast(`已移除常用資料夾「${preset.label}」`, 'info');
        });

        chip.append(editBtn, delBtn);
        chip.addEventListener('click', async () => {
          state.activePresetId = preset.id;
          await saveFolderConfig(state.folderPresets, preset.id);
          renderPresetList();
          updateDirDisplay();
        });

        presetListEl.appendChild(chip);
      });
    }

    function updateDirDisplay() {
      const subPreview = state.useSubfolder ? ` / ${getFolderName()}` : '';
      const activeTarget = getActiveDirTarget();

      nativeHintBar.style.display =
        state.nativeHost.checked && !state.nativeHost.available ? 'flex' : 'none';

      if (activeTarget?.nativePath) {
        const prefix = activeTarget.isTemp ? '存檔路徑（臨時）：' : '存檔路徑：';
        const winSub = state.useSubfolder ? `\\${getFolderName()}` : '';
        dirSubnoteText.textContent = `${prefix}${activeTarget.nativePath}${winSub}`;
        dirSubnoteText.title = `本機母資料夾：${activeTarget.nativePath}`;
        permBadge.style.display = 'inline-block';
        if (state.nativeHost.available) {
          permBadge.className = 'perm-badge granted';
          permBadge.textContent = '檔案總管整合';
          permBadge.title = '下載後可直接開啟 Windows 檔案總管並反白定位檔案';
        } else {
          permBadge.className = 'perm-badge prompt';
          permBadge.textContent = '需安裝本機整合';
          permBadge.title = '請先執行 native-host\\install.bat 啟用本機檔案總管整合';
        }
      } else if (activeTarget?.handle) {
        const folderLabel = activeTarget.handle.name || activeTarget.label;
        const prefix = activeTarget.isTemp ? '存檔路徑（臨時）：' : '存檔路徑：';
        dirSubnoteText.textContent = `${prefix}${folderLabel}${subPreview}`;
        dirSubnoteText.title = `母資料夾：${folderLabel}`;

        (async () => {
          try {
            const status = await activeTarget.handle.queryPermission({ mode: 'readwrite' });
            if (getActiveDirTarget()?.id !== activeTarget.id) return;
            permBadge.style.display = 'inline-block';
            if (status === 'granted') {
              permBadge.className = 'perm-badge granted';
              permBadge.textContent = '已授權';
              permBadge.title = '此工作階段已取得寫入權限，下載時無需再次確認';
            } else {
              permBadge.className = 'perm-badge prompt';
              permBadge.textContent = '下載時確認權限';
              permBadge.title = '點選下載時 Chrome 會詢問權限，可選擇「每次造訪時都允許」';
            }
          } catch {
            permBadge.style.display = 'none';
          }
        })();
      } else {
        dirSubnoteText.textContent = `存檔路徑：Chrome 預設下載${subPreview}`;
        dirSubnoteText.title = '將存入 Chrome 預設下載位置';
        permBadge.style.display = 'none';
      }
    }

    function updateDownloadButton() {
      const selectedCount = state.files.filter((f) => f.selected).length;
      downloadBtn.textContent = `下載已勾選檔案 (${selectedCount})`;
      downloadBtn.disabled = selectedCount === 0;
    }

    function renderFileList() {
      fileListEl.innerHTML = '';
      if (state.files.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-hint';
        empty.textContent = '未偵測到本文或附件下載按鈕（仍可使用上方命名複製功能）';
        fileListEl.appendChild(empty);
        return;
      }

      let attachSeq = 0;
      state.files.forEach((file) => {
        if (file.kind !== 'main') attachSeq += 1;
        const currentSeq = attachSeq;

        const wrap = document.createElement('div');
        wrap.className = 'file-item-wrap';

        const row = document.createElement('div');
        row.className = 'file-item';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = file.selected;
        chk.addEventListener('change', () => {
          file.selected = chk.checked;
          updateDownloadButton();
        });

        const tag = document.createElement('span');
        tag.className = `tag ${file.kind === 'main' ? 'tag-main' : 'tag-att'}`;
        tag.textContent = file.label;

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'file-name-input';
        nameInput.value = getEffectiveFileBaseName(file, currentSeq);
        nameInput.addEventListener('input', () => {
          file.customBaseName = nameInput.value;
        });

        const extSpan = document.createElement('span');
        extSpan.className = 'ext-hint';
        extSpan.title = '實際下載時將依伺服器回傳自動保留原副檔名';
        extSpan.textContent = file.hintExt || '.pdf';

        const cpBtn = document.createElement('button');
        cpBtn.type = 'button';
        cpBtn.className = 'btn-sm';
        cpBtn.textContent = '複製';
        cpBtn.addEventListener('click', () => {
          const val = sanitizeSegment(nameInput.value, 110);
          copyText(val, `已複製檔名：${val}`);
        });

        row.append(chk, tag, nameInput, extSpan, cpBtn);
        wrap.appendChild(row);

        if (state.showUrls) {
          const urlRow = document.createElement('div');
          urlRow.className = 'file-url-row';

          const rawHint = file.rawFilename ? `[attr:${file.rawFilename}] ` : '';
          const urlText = document.createElement('div');
          urlText.className = 'file-url-text';
          urlText.title = `${rawHint}${file.url || ''}`;
          urlText.textContent = `${rawHint}${file.url || '(空網址)'}`;

          const cpUrlBtn = document.createElement('button');
          cpUrlBtn.type = 'button';
          cpUrlBtn.className = 'btn-sm';
          cpUrlBtn.textContent = '複製網址';
          cpUrlBtn.addEventListener('click', () => {
            copyText(file.url || '', `已複製 ${file.label} 網址`);
          });

          urlRow.append(urlText, cpUrlBtn);
          wrap.appendChild(urlRow);
        }

        fileListEl.appendChild(wrap);
      });
    }

    function refreshAll() {
      const fName = getFolderName();
      const dName = getMainDocBaseName();
      folderVal.textContent = fName;
      folderVal.title = fName;
      docVal.textContent = dName;
      docVal.title = dName;
      updateDirDisplay();
      renderFileList();
      updateDownloadButton();
    }

    pickTempDirBtn.addEventListener('click', async () => {
      if (state.nativeHost.available) {
        try {
          const active = getActiveDirTarget();
          const res = await chrome.runtime.sendMessage({
            type: 'NATIVE_PICK_FOLDER',
            initialPath: active?.nativePath || ''
          });
          if (res?.cancelled) return;
          if (res?.ok && res.path) {
            state.tempDir = { nativePath: res.path, handle: null, name: res.name || res.path };
            state.activePresetId = '__temp__';
            renderPresetList();
            updateDirDisplay();
            showToast(`已臨時選擇母資料夾：「${res.path}」（點「存常用」可加入常用清單）`, 'success');
            return;
          }
          if (res?.error) {
            showToast(`選擇母資料夾失敗：${res.error}`, 'error');
            return;
          }
        } catch (err) {
          showToast(`選擇母資料夾失敗：${err?.message || '未知錯誤'}`, 'error');
          return;
        }
      }

      if (typeof window.showDirectoryPicker !== 'function') {
        showToast('此頁面或瀏覽器不支援自選母資料夾（請安裝 native-host 或於 HTTPS 環境使用 Chrome）', 'error');
        return;
      }
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        state.tempDir = { nativePath: '', handle, name: handle.name };
        state.activePresetId = '__temp__';
        renderPresetList();
        updateDirDisplay();
        showToast(`已臨時選擇母資料夾：「${handle.name}」（點「存常用」可加入常用清單）`, 'success');
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast(`選擇母資料夾失敗：${err?.message || '未知錯誤'}`, 'error');
        }
      }
    });

    addPresetBtn.addEventListener('click', async () => {
      if (state.nativeHost.available) {
        try {
          const active = getActiveDirTarget();
          const res = await chrome.runtime.sendMessage({
            type: 'NATIVE_PICK_FOLDER',
            initialPath: active?.nativePath || ''
          });
          if (res?.cancelled) return;
          if (res?.ok && res.path) {
            const existing = state.folderPresets.find(
              (p) => p.nativePath && p.nativePath.toLowerCase() === res.path.toLowerCase()
            );
            if (existing) {
              state.activePresetId = existing.id;
              await saveFolderConfig(state.folderPresets, state.activePresetId);
              renderPresetList();
              updateDirDisplay();
              showToast(`已切換至既有常用資料夾：「${existing.label}」`, 'info');
              return;
            }
            const newPreset = {
              id: `preset_${Date.now()}`,
              label: res.name || `資料夾 ${state.folderPresets.length + 1}`,
              nativePath: res.path,
              handle: null,
              addedAt: Date.now()
            };
            state.folderPresets.push(newPreset);
            state.activePresetId = newPreset.id;
            await saveFolderConfig(state.folderPresets, state.activePresetId);
            renderPresetList();
            updateDirDisplay();
            showToast(`已新增常用資料夾：「${newPreset.label}」`, 'success');
            return;
          }
          if (res?.error) {
            showToast(`新增母資料夾失敗：${res.error}`, 'error');
            return;
          }
        } catch (err) {
          showToast(`新增母資料夾失敗：${err?.message || '未知錯誤'}`, 'error');
          return;
        }
      }

      if (typeof window.showDirectoryPicker !== 'function') {
        showToast('此頁面或瀏覽器不支援自選母資料夾（請安裝 native-host 或於 HTTPS 環境使用 Chrome）', 'error');
        return;
      }
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });

        // 檢查是否已經加入過同一個資料夾
        let existing = null;
        for (const p of state.folderPresets) {
          try {
            if (p.handle && (await p.handle.isSameEntry(handle))) {
              existing = p;
              break;
            }
          } catch {
            // ignore
          }
        }

        if (existing) {
          existing.handle = handle;
          state.activePresetId = existing.id;
          await saveFolderConfig(state.folderPresets, state.activePresetId);
          renderPresetList();
          updateDirDisplay();
          showToast(`已切換至既有常用資料夾：「${existing.label}」`, 'info');
          return;
        }

        const newPreset = {
          id: `preset_${Date.now()}`,
          label: handle.name || `資料夾 ${state.folderPresets.length + 1}`,
          nativePath: '',
          handle,
          addedAt: Date.now()
        };
        state.folderPresets.push(newPreset);
        state.activePresetId = newPreset.id;
        await saveFolderConfig(state.folderPresets, state.activePresetId);
        renderPresetList();
        updateDirDisplay();
        showToast(`已新增常用資料夾：「${newPreset.label}」`, 'success');
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast(`新增母資料夾失敗：${err?.message || '未知錯誤'}`, 'error');
        }
      }
    });

    async function commitPresetRename() {
      if (!state.editingPresetId) return;
      const target = state.folderPresets.find((p) => p.id === state.editingPresetId);
      const nextLabel = renameInput.value.trim();
      if (target && nextLabel) {
        target.label = nextLabel;
        await saveFolderConfig(state.folderPresets, state.activePresetId);
        renderPresetList();
        showToast(`已更新標籤名稱為「${nextLabel}」`, 'success');
      }
      state.editingPresetId = null;
      renameBar.style.display = 'none';
    }

    renameSaveBtn.addEventListener('click', commitPresetRename);
    renameCancelBtn.addEventListener('click', () => {
      state.editingPresetId = null;
      renameBar.style.display = 'none';
    });
    renameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitPresetRename();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        state.editingPresetId = null;
        renameBar.style.display = 'none';
      }
    });

    openFolderBtn.addEventListener('click', async () => {
      const last = state.lastDownload;
      if (!last) return;

      if (last.mode === 'native') {
        try {
          const res = await chrome.runtime.sendMessage({
            type: 'NATIVE_OPEN_FOLDER',
            path: last.dirPath || '',
            filePath: last.filePath || ''
          });
          if (res?.ok) {
            showToast('已開啟檔案總管並定位至下載位置', 'success');
          } else {
            showToast(res?.error || '無法開啟檔案總管，請確認已執行 native-host\\install.bat', 'error');
          }
        } catch (err) {
          showToast(`開啟檔案總管失敗：${err?.message || '未知錯誤'}`, 'error');
        }
        return;
      }

      if (last.mode === 'chrome') {
        try {
          const res = await chrome.runtime.sendMessage({
            type: 'OPEN_DOWNLOAD_FOLDER',
            downloadId: last.downloadId ?? null
          });
          if (res?.ok) {
            showToast('已開啟檔案總管並定位至下載資料夾', 'success');
          } else {
            showToast(res?.error || '無法開啟下載資料夾', 'error');
          }
        } catch (err) {
          showToast(`開啟下載資料夾失敗：${err?.message || '未知錯誤'}`, 'error');
        }
        return;
      }

      if (last.mode === 'fsa' && last.targetDirHandle) {
        if (typeof window.showDirectoryPicker !== 'function') {
          showToast('目前環境不支援開啟本機資料夾視窗', 'error');
          return;
        }
        try {
          showToast(`開啟「${last.displayPath}」（安裝 native-host\\install.bat 可改為直接開啟檔案總管）`, 'info');
          await window.showDirectoryPicker({ startIn: last.targetDirHandle });
        } catch (err) {
          if (err?.name !== 'AbortError') {
            showToast(`開啟資料夾視窗失敗：${err?.message || '未知錯誤'}`, 'error');
          }
        }
      }
    });

    (async () => {
      try {
        const ping = await chrome.runtime.sendMessage({ type: 'NATIVE_PING' });
        state.nativeHost = {
          checked: true,
          available: Boolean(ping?.available),
          version: ping?.version || '',
          extensionId: ping?.extensionId || ''
        };
      } catch {
        state.nativeHost.checked = true;
        state.nativeHost.available = false;
      }

      const { presets, activePresetId } = await loadFolderConfig();
      state.folderPresets = presets;
      state.activePresetId = activePresetId;
      renderPresetList();
      updateDirDisplay();

      const savedLast = await loadLastDownloadRecord();
      if (savedLast) {
        state.lastDownload = savedLast;
      } else {
        try {
          const res = await chrome.runtime.sendMessage({ type: 'GET_LAST_DOWNLOAD_ID' });
          if (res?.ok && typeof res.lastDownloadId === 'number') {
            state.lastDownload = {
              mode: 'chrome',
              downloadId: res.lastDownloadId,
              displayPath: 'Chrome 預設下載資料夾'
            };
          }
        } catch {
          // ignore
        }
      }
      updateOpenFolderButton();
    })();

    dateInput.addEventListener('input', () => {
      state.rocDate = dateInput.value;
      refreshAll();
    });
    numInput.addEventListener('input', () => {
      state.docNumber = numInput.value;
      refreshAll();
    });
    sumInput.addEventListener('input', () => {
      state.summary = sumInput.value;
      refreshAll();
    });

    folderCopyBtn.addEventListener('click', () => {
      const v = getFolderName();
      copyText(v, `已複製資料夾名稱：${v}`);
    });
    docCopyBtn.addEventListener('click', () => {
      const v = getMainDocBaseName();
      copyText(v, `已複製本文檔名：${v}`);
    });
    copyAllAttBtn.addEventListener('click', () => {
      let seq = 0;
      const attNames = state.files
        .filter((f) => f.kind === 'attachment')
        .map((f) => {
          seq += 1;
          return sanitizeSegment(getEffectiveFileBaseName(f, seq), 110);
        });
      const fallback = `${sanitizeSegment(state.rocDate, 12)}_${sanitizeSegment(state.docNumber, 50)}_附件1`;
      const text = (attNames.length ? attNames : [fallback]).join('\n');
      copyText(text, `已複製附件檔名（共 ${attNames.length || 1} 筆）`);
    });

    downloadBtn.addEventListener('click', async () => {
      let seq = 0;
      const selectedItems = [];
      state.files.forEach((f) => {
        if (f.kind !== 'main') seq += 1;
        if (!f.selected) return;
        selectedItems.push({
          url: f.url,
          baseName: sanitizeSegment(getEffectiveFileBaseName(f, seq), 110),
          fallbackExt: f.hintExt || '.pdf'
        });
      });

      if (selectedItems.length === 0) return;

      downloadBtn.disabled = true;
      downloadBtn.textContent = '準備下載...';

      try {
        const activeTarget = getActiveDirTarget();
        if (activeTarget?.nativePath) {
          downloadBtn.textContent = `儲存中 (${selectedItems.length} 個檔案)...`;
          const res = await chrome.runtime.sendMessage({
            type: 'START_NATIVE_BATCH_DOWNLOAD',
            payload: {
              parentDir: activeTarget.nativePath,
              folderName: getFolderName(),
              useSubfolder: state.useSubfolder,
              items: selectedItems
            }
          });

          if (!res?.ok) {
            showToast(res?.error || '本機批次存檔失敗，請確認已執行 native-host\\install.bat', 'error');
          } else {
            if (res.successCount > 0) {
              state.lastDownload = {
                mode: 'native',
                filePath: res.savedFilePath || '',
                dirPath: res.savedDirPath || activeTarget.nativePath,
                displayPath: res.displayPath || activeTarget.nativePath
              };
              await saveLastDownloadRecord(state.lastDownload);
              updateOpenFolderButton();
            }

            if (res.failedCount === 0) {
              showToast(`已成功儲存 ${res.successCount} 個檔案至「${res.displayPath}」`, 'success');
            } else {
              const firstErr = Array.isArray(res.errors) && res.errors.length > 0 ? `｜原因：${res.errors[0]}` : '';
              showToast(
                `完成 ${res.successCount} 個、失敗 ${res.failedCount} 個（位置：${res.displayPath}）${firstErr}`,
                res.successCount > 0 ? 'info' : 'error'
              );
            }
          }
        } else if (activeTarget?.handle) {
          const result = await downloadDirectToParentDir(
            activeTarget.handle,
            getFolderName(),
            state.useSubfolder,
            selectedItems,
            (done, total) => {
              downloadBtn.textContent = `儲存中 (${done}/${total})...`;
            }
          );

          if (result.successCount > 0 && result.targetDirHandle) {
            state.lastDownload = {
              mode: 'fsa',
              targetDirHandle: result.targetDirHandle,
              displayPath: result.displayPath
            };
            await saveLastDownloadRecord(state.lastDownload);
            updateOpenFolderButton();
            updateDirDisplay();
          }

          if (result.failedCount === 0) {
            showToast(`已成功儲存 ${result.successCount} 個檔案至「${result.displayPath}」`, 'success');
          } else {
            const firstErr = Array.isArray(result.errors) && result.errors.length > 0 ? `｜原因：${result.errors[0]}` : '';
            showToast(
              `完成 ${result.successCount} 個、失敗 ${result.failedCount} 個（位置：${result.displayPath}）${firstErr}`,
              result.successCount > 0 ? 'info' : 'error'
            );
          }
        } else {
          const res = await chrome.runtime.sendMessage({
            type: 'START_BATCH_DOWNLOAD',
            payload: {
              folderName: getFolderName(),
              useSubfolder: state.useSubfolder,
              items: selectedItems
            }
          });

          if (res?.ok) {
            const targetHint = state.useSubfolder ? `至資料夾「${getFolderName()}」` : '';
            state.lastDownload = {
              mode: 'chrome',
              downloadId: typeof res.lastDownloadId === 'number' ? res.lastDownloadId : null,
              displayPath: state.useSubfolder
                ? `Chrome 預設下載 / ${getFolderName()}`
                : 'Chrome 預設下載'
            };
            await saveLastDownloadRecord(state.lastDownload);
            updateOpenFolderButton();
            showToast(`已開始下載 ${res.startedCount} 個檔案${targetHint}`, 'success');
          } else {
            showToast(res?.error || '批次下載失敗，請確認公文系統登入狀態', 'error');
          }
        }
      } catch (err) {
        showToast(`下載失敗：${err?.message || '未知錯誤'}`, 'error');
      } finally {
        updateDownloadButton();
      }
    });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closePanel();
      }
    };

    function closePanel() {
      panel.remove();
      cleanupDrag();
      window.removeEventListener('keydown', onKeyDown);
      if (activePanelCleanup === closePanel) {
        activePanelCleanup = null;
      }
    }

    activePanelCleanup = closePanel;
    closeBtn.addEventListener('click', closePanel);
    window.addEventListener('keydown', onKeyDown);

    refreshAll();
  }

  window.__EDMS_DOC_HELPER__ = {
    openPanel,
    copyText,
    showToast
  };
})();