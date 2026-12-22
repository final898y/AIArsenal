/**
 * 公文命名與批次下載助手 (EDMS Doc Downloader) - 浮動面板與通知元件 (Shadow DOM)
 *
 * 職責：
 * 1. 提供 Shadow DOM 隔離的浮動命名/下載控制面板（支援拖曳、即時微調、勾選下載、單鍵複製）
 * 2. 支援透過 File System Access API 自選電腦任意母資料夾（含 IndexedDB 記憶）並建立子資料夾直接存檔
 * 3. 未選擇母資料夾時自動退回 chrome.downloads（Chrome 預設下載資料夾）雙軌運作
 * 4. 提供剪貼簿複製（含 fallback）與 Toast 動作回饋通知
 */
(() => {
  if (window.__EDMS_DOC_HELPER__) {
    return;
  }

  const HOST_ID = 'edms-doc-helper-host';
  const IDB_NAME = 'edms_doc_downloader_db';
  const IDB_STORE = 'handles';
  const IDB_KEY_PARENT_DIR = 'parentDirHandle';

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

  async function saveParentDirHandle(handle) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(handle, IDB_KEY_PARENT_DIR);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      console.warn('[EDMS] 記憶母資料夾失敗:', err);
    }
  }

  async function loadParentDirHandle() {
    try {
      const db = await openHandleDb();
      const handle = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY_PARENT_DIR);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return handle;
    } catch {
      return null;
    }
  }

  async function clearParentDirHandle() {
    try {
      const db = await openHandleDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(IDB_KEY_PARENT_DIR);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // ignore
    }
  }

  // ============================================================================
  // 回應標頭副檔名解析與直接寫入本機資料夾
  // ============================================================================

  function extractFilenameFromDisposition(disposition) {
    if (!disposition) return '';
    // RFC 5987: filename*=UTF-8''%E9%99%84%E4%BB%B61.pdf
    const utf8Match = disposition.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/i);
    if (utf8Match) {
      try {
        return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
      } catch {
        return utf8Match[1].trim();
      }
    }
    // 標準格式: filename="1218200A00_ATTCH1.pdf" 或 filename=abc.pdf
    const plainMatch = disposition.match(/filename\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\r\n]+))/i);
    if (plainMatch) {
      return (plainMatch[1] || plainMatch[2] || plainMatch[3] || '').trim();
    }
    return '';
  }

  function resolveExtensionFromResponse(response, fallbackExt) {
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
        // 檔案已存在，嘗試加編號避免覆蓋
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

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (onProgress) onProgress(i + 1, items.length);

      try {
        const res = await fetch(item.url, { credentials: 'include' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const ext = resolveExtensionFromResponse(res, item.fallbackExt);
        const safeBase = sanitizeSegment(item.baseName, 110) || `document_${i + 1}`;
        const fileHandle = await getUniqueFileHandle(targetDir, safeBase, ext);
        const writable = await fileHandle.createWritable();

        if (res.body && typeof res.body.pipeTo === 'function') {
          await res.body.pipeTo(writable);
        } else {
          const blob = await res.blob();
          await writable.write(blob);
          await writable.close();
        }
        successCount += 1;
      } catch (err) {
        console.error('[EDMS] 直接寫入檔案失敗:', item.url, err);
        failedCount += 1;
      }
    }

    return {
      successCount,
      failedCount,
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
        width: 490px;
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
      }

      .file-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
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
        max-height: 185px;
        overflow-y: auto;
      }
      .file-item {
        display: flex;
        align-items: center;
        gap: 7px;
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 6px 8px;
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

  function enableDrag(panel, handle) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;

    handle.addEventListener('mousedown', (e) => {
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
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const nextLeft = Math.max(8, Math.min(window.innerWidth - 100, originLeft + (e.clientX - startX)));
      const nextTop = Math.max(8, Math.min(window.innerHeight - 60, originTop + (e.clientY - startY)));
      panel.style.left = `${nextLeft}px`;
      panel.style.top = `${nextTop}px`;
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });
  }

  function openPanel(data) {
    const shadow = ensureShadowRoot();
    const existing = shadow.querySelector('.panel');
    if (existing) existing.remove();

    const state = {
      rocDate: data.rocDate || '',
      docNumber: data.docNumber || '',
      summary: data.summary || '',
      originalSummary: data.summary || '',
      fullSubject: data.fullSubject || '',
      useSubfolder: true,
      parentDirHandle: null,
      files: (data.files || []).map((f, idx) => ({
        ...f,
        selected: f.selected !== false,
        customBaseName: null,
        attIndex: f.kind === 'attachment' ? idx : 0
      }))
    };

    const panel = document.createElement('div');
    panel.className = 'panel';

    // Header
    const header = document.createElement('div');
    header.className = 'panel-header';

    const title = document.createElement('div');
    title.className = 'panel-title';
    title.textContent = '📂 公文命名與批次下載助手';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-btn';
    closeBtn.type = 'button';
    closeBtn.title = '關閉 (Esc)';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => panel.remove());

    header.append(title, closeBtn);
    enableDrag(panel, header);

    // Body
    const body = document.createElement('div');
    body.className = 'panel-body';

    // Section 1: 基本欄位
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

    // Section 2: 快速複製預覽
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

    // Section 3: 儲存位置（自選母資料夾）
    const secTargetDir = document.createElement('div');
    secTargetDir.className = 'section';

    const secDirTitle = document.createElement('div');
    secDirTitle.className = 'section-title';
    const secDirTitleText = document.createElement('span');
    secDirTitleText.textContent = '3. 儲存母資料夾（可自選電腦任意位置）';
    const resetDirBtn = document.createElement('button');
    resetDirBtn.type = 'button';
    resetDirBtn.className = 'link-btn danger';
    resetDirBtn.textContent = '重設為預設下載資料夾';
    resetDirBtn.style.display = 'none';
    secDirTitle.append(secDirTitleText, resetDirBtn);
    secTargetDir.appendChild(secDirTitle);

    const dirBox = document.createElement('div');
    dirBox.className = 'dir-box';
    const dirPathEl = document.createElement('span');
    dirPathEl.className = 'dir-path';
    dirPathEl.textContent = 'Chrome 預設下載資料夾';
    const pickDirBtn = document.createElement('button');
    pickDirBtn.type = 'button';
    pickDirBtn.className = 'btn-sm accent';
    pickDirBtn.textContent = '📂 選擇母資料夾';
    dirBox.append(dirPathEl, pickDirBtn);

    const dirSubnote = document.createElement('div');
    dirSubnote.className = 'dir-subnote';
    dirSubnote.textContent = '將直接在所選母資料夾下建立「日期_摘要」子資料夾並存檔。';

    secTargetDir.append(dirBox, dirSubnote);

    // Section 4: 檔案勾選與下載清單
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

    toolbar.append(subLbl, toggleAllBtn);
    secFiles.appendChild(toolbar);

    const fileListEl = document.createElement('div');
    fileListEl.className = 'file-list';
    secFiles.appendChild(fileListEl);

    body.append(secFields, secPreview, secTargetDir, secFiles);

    // Footer
    const footer = document.createElement('div');
    footer.className = 'panel-footer';
    const footerNote = document.createElement('div');
    footerNote.className = 'footer-note';
    footerNote.textContent = '下載時將自動偵測並保留原檔案副檔名';

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'btn-primary';
    footer.append(footerNote, downloadBtn);

    panel.append(header, body, footer);
    shadow.appendChild(panel);

    // Computed helpers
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

    function updateDirDisplay() {
      const subPreview = state.useSubfolder ? ` / ${getFolderName()}` : '';
      if (state.parentDirHandle) {
        dirBox.classList.add('custom');
        dirPathEl.textContent = `📂 ${state.parentDirHandle.name}`;
        dirPathEl.title = `母資料夾：${state.parentDirHandle.name}`;
        resetDirBtn.style.display = 'inline';
        dirSubnote.textContent = `存檔路徑：${state.parentDirHandle.name}${subPreview}`;
      } else {
        dirBox.classList.remove('custom');
        dirPathEl.textContent = 'Chrome 預設下載資料夾';
        dirPathEl.title = '未指定自訂母資料夾，將存入 Chrome 預設下載位置';
        resetDirBtn.style.display = 'none';
        dirSubnote.textContent = `存檔路徑：Chrome 預設下載${subPreview}`;
      }
    }

    function updateDownloadButton() {
      const selectedCount = state.files.filter((f) => f.selected).length;
      downloadBtn.textContent = `⬇️ 下載已勾選檔案 (${selectedCount})`;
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
        fileListEl.appendChild(row);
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

    // 母資料夾選擇與清除事件
    pickDirBtn.addEventListener('click', async () => {
      if (typeof window.showDirectoryPicker !== 'function') {
        showToast('此頁面或瀏覽器不支援自選母資料夾（需 HTTPS 環境的 Chrome），將使用預設下載資料夾', 'error');
        return;
      }
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        state.parentDirHandle = handle;
        await saveParentDirHandle(handle);
        updateDirDisplay();
        showToast(`已設定母資料夾：「${handle.name}」`, 'success');
      } catch (err) {
        if (err?.name !== 'AbortError') {
          showToast(`選擇母資料夾失敗：${err?.message || '未知錯誤'}`, 'error');
        }
      }
    });

    resetDirBtn.addEventListener('click', async () => {
      state.parentDirHandle = null;
      await clearParentDirHandle();
      updateDirDisplay();
      showToast('已重設為 Chrome 預設下載資料夾', 'info');
    });

    // 載入上次記憶的母資料夾
    (async () => {
      const savedHandle = await loadParentDirHandle();
      if (savedHandle) {
        state.parentDirHandle = savedHandle;
        updateDirDisplay();
      }
    })();

    // Event bindings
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
        if (state.parentDirHandle) {
          // 模式 A：直接寫入使用者自選的母資料夾並自動建立子資料夾
          const result = await downloadDirectToParentDir(
            state.parentDirHandle,
            getFolderName(),
            state.useSubfolder,
            selectedItems,
            (done, total) => {
              downloadBtn.textContent = `儲存中 (${done}/${total})...`;
            }
          );

          if (result.failedCount === 0) {
            showToast(`已成功儲存 ${result.successCount} 個檔案至「${result.displayPath}」`, 'success');
          } else {
            showToast(
              `完成 ${result.successCount} 個、失敗 ${result.failedCount} 個（位置：${result.displayPath}）`,
              result.successCount > 0 ? 'info' : 'error'
            );
          }
        } else {
          // 模式 B：使用 chrome.downloads 存至 Chrome 預設下載資料夾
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

    // Esc 快捷關閉面板
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        panel.remove();
        window.removeEventListener('keydown', onKeyDown);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    refreshAll();
  }

  window.__EDMS_DOC_HELPER__ = {
    openPanel,
    copyText,
    showToast
  };
})();
