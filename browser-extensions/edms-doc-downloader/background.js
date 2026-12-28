/**
 * 公文命名與批次下載助手 (EDMS Doc Downloader) - Background Service Worker (MV3)
 *
 * 職責：
 * 1. 建立與維護右鍵選單 (支援 frame / page / selection)
 * 2. 跨頁框擷取公文本文（發文日期、完整發文字號、主旨）與主頁面附件下載清單
 * 3. 協調浮動編輯面板 (content-panel.js) 與快速複製動作
 * 4. 解包 Editor_LIB_Viewer_File 檢視頁並透過 chrome.downloads + onDeterminingFilename 下載
 */

const MENU_IDS = {
  ROOT: 'edms-doc-root',
  OPEN_PANEL: 'edms-doc-open-panel',
  SEP_1: 'edms-doc-sep-1',
  COPY_FOLDER: 'edms-doc-copy-folder',
  COPY_DOC: 'edms-doc-copy-doc',
  COPY_ATTACHMENTS: 'edms-doc-copy-attachments',
  SEP_2: 'edms-doc-sep-2',
  DOWNLOAD_ALL: 'edms-doc-download-all'
};

const STORAGE_KEY_PENDING = 'pendingDownloads';
const STORAGE_KEY_LAST_DOWNLOAD = 'lastDownloadId';
const NATIVE_HOST_NAME = 'com.edms.doc_downloader.host';
const PENDING_TTL_MS = 10 * 60 * 1000;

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

// ============================================================================
// 右鍵選單註冊與生命週期管理
// ============================================================================

async function registerContextMenus() {
  try {
    await chrome.contextMenus.removeAll();

    const contexts = ['page', 'frame', 'selection'];

    chrome.contextMenus.create({
      id: MENU_IDS.ROOT,
      title: '公文命名與批次下載助手',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.OPEN_PANEL,
      parentId: MENU_IDS.ROOT,
      title: '開啟命名與批次下載面板',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.SEP_1,
      parentId: MENU_IDS.ROOT,
      type: 'separator',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.COPY_FOLDER,
      parentId: MENU_IDS.ROOT,
      title: '複製資料夾名稱 (日期_摘要)',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.COPY_DOC,
      parentId: MENU_IDS.ROOT,
      title: '複製本文檔名 (日期_文號_摘要)',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.COPY_ATTACHMENTS,
      parentId: MENU_IDS.ROOT,
      title: '複製附件檔名清單 (日期_文號_附件N)',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.SEP_2,
      parentId: MENU_IDS.ROOT,
      type: 'separator',
      contexts
    });

    chrome.contextMenus.create({
      id: MENU_IDS.DOWNLOAD_ALL,
      parentId: MENU_IDS.ROOT,
      title: '一鍵下載全部（存至 Chrome 預設下載）',
      contexts
    });
  } catch (err) {
    console.error('[EDMS] 建立右鍵選單失敗:', err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await registerContextMenus();
});

chrome.runtime.onStartup.addListener(async () => {
  await registerContextMenus();
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    await withPendingLock(async () => {
      const list = await getPendingDownloads();
      const filtered = list.filter((item) => item.tabId !== tabId);
      if (filtered.length !== list.length) {
        await chrome.storage.session.set({ [STORAGE_KEY_PENDING]: filtered });
      }
    });
  } catch (err) {
    console.warn('[EDMS] 清理分頁暫存失敗:', err);
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;
  await handleOpenPanel(tab.id, 0);
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  const frameId = typeof info.frameId === 'number' ? info.frameId : 0;

  switch (info.menuItemId) {
    case MENU_IDS.OPEN_PANEL:
      await handleOpenPanel(tab.id, frameId);
      break;
    case MENU_IDS.COPY_FOLDER:
      await handleQuickCopy(tab.id, frameId, 'folder');
      break;
    case MENU_IDS.COPY_DOC:
      await handleQuickCopy(tab.id, frameId, 'doc');
      break;
    case MENU_IDS.COPY_ATTACHMENTS:
      await handleQuickCopy(tab.id, frameId, 'attachments');
      break;
    case MENU_IDS.DOWNLOAD_ALL:
      await handleQuickDownloadAll(tab.id, frameId);
      break;
    default:
      break;
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'START_BATCH_DOWNLOAD') {
    (async () => {
      try {
        const tabId = sender.tab?.id ?? null;
        const result = await executeBatchDownload(message.payload, tabId);
        sendResponse({ ok: true, ...result });
      } catch (err) {
        console.error('[EDMS] 批次下載發生錯誤:', err);
        sendResponse({ ok: false, error: err?.message || '批次下載失敗' });
      }
    })();
    return true;
  }

  if (message?.type === 'NATIVE_PING') {
    (async () => {
      try {
        const res = await chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, { action: 'ping' });
        sendResponse({
          ok: true,
          available: Boolean(res?.ok),
          version: res?.version || '',
          extensionId: chrome.runtime.id
        });
      } catch (err) {
        sendResponse({
          ok: true,
          available: false,
          error: err?.message || '尚未安裝本機檔案總管整合工具',
          extensionId: chrome.runtime.id
        });
      }
    })();
    return true;
  }

  if (message?.type === 'NATIVE_PICK_FOLDER') {
    (async () => {
      try {
        const res = await chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, {
          action: 'pick_folder',
          initialPath: message.initialPath || ''
        });
        sendResponse(res || { ok: false, error: '未收到本機回應' });
      } catch (err) {
        sendResponse({
          ok: false,
          hostUnavailable: true,
          error: err?.message || '無法連線本機檔案總管整合工具'
        });
      }
    })();
    return true;
  }

  if (message?.type === 'NATIVE_OPEN_FOLDER') {
    (async () => {
      try {
        const res = await chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, {
          action: 'open_folder',
          path: message.path || '',
          filePath: message.filePath || ''
        });
        sendResponse(res || { ok: false, error: '未收到本機回應' });
      } catch (err) {
        sendResponse({
          ok: false,
          hostUnavailable: true,
          error: err?.message || '無法連線本機檔案總管整合工具'
        });
      }
    })();
    return true;
  }

  if (message?.type === 'START_NATIVE_BATCH_DOWNLOAD') {
    (async () => {
      try {
        const result = await executeNativeBatchDownload(message.payload);
        sendResponse({ ok: true, ...result });
      } catch (err) {
        console.error('[EDMS] 本機批次存檔發生錯誤:', err);
        sendResponse({ ok: false, error: err?.message || '本機批次存檔失敗' });
      }
    })();
    return true;
  }

  if (message?.type === 'OPEN_DOWNLOAD_FOLDER') {
    (async () => {
      try {
        let targetId = typeof message.downloadId === 'number' ? message.downloadId : null;
        if (targetId === null) {
          const stored = await chrome.storage.session.get(STORAGE_KEY_LAST_DOWNLOAD);
          if (typeof stored[STORAGE_KEY_LAST_DOWNLOAD] === 'number') {
            targetId = stored[STORAGE_KEY_LAST_DOWNLOAD];
          }
        }

        if (targetId !== null) {
          const found = await chrome.downloads.search({ id: targetId });
          if (Array.isArray(found) && found.length > 0) {
            chrome.downloads.show(targetId);
            sendResponse({ ok: true, mode: 'item', downloadId: targetId });
            return;
          }
        }

        chrome.downloads.showDefaultFolder();
        sendResponse({ ok: true, mode: 'default' });
      } catch (err) {
        console.error('[EDMS] 開啟下載資料夾失敗:', err);
        try {
          chrome.downloads.showDefaultFolder();
          sendResponse({ ok: true, mode: 'default' });
        } catch (fallbackErr) {
          sendResponse({ ok: false, error: fallbackErr?.message || '無法開啟下載資料夾' });
        }
      }
    })();
    return true;
  }

  if (message?.type === 'GET_LAST_DOWNLOAD_ID') {
    (async () => {
      try {
        const stored = await chrome.storage.session.get(STORAGE_KEY_LAST_DOWNLOAD);
        const lastDownloadId =
          typeof stored[STORAGE_KEY_LAST_DOWNLOAD] === 'number'
            ? stored[STORAGE_KEY_LAST_DOWNLOAD]
            : null;
        sendResponse({ ok: true, lastDownloadId });
      } catch {
        sendResponse({ ok: true, lastDownloadId: null });
      }
    })();
    return true;
  }

  return false;
});

// ============================================================================
// 檔名、文字與檢視頁解析工具
// ============================================================================

function toHalfWidthDigits(str) {
  return String(str || '').replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
  );
}

function getTodayRocDate() {
  const now = new Date();
  const rocYear = String(now.getFullYear() - 1911).padStart(3, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${rocYear}${month}${day}`;
}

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

function extractContentUrlFromViewerHtml(html, baseUrl) {
  const raw = String(html || '');
  const match =
    raw.match(/"contentUrl"\s*:\s*"([^"]+)"/i) ||
    raw.match(/contentUrl\s*[:=]\s*["']([^"']+)["']/i);
  if (!match) return '';

  const unescaped = match[1].replace(/\\\//g, '/').replace(/&amp;/g, '&').trim();
  if (!unescaped) return '';

  try {
    return new URL(unescaped, baseUrl).href;
  } catch {
    return '';
  }
}

async function resolveViewerUrlIfNeeded(url) {
  if (!url) return url;
  if (!/Editor_LIB_Viewer_File/i.test(url)) {
    return url;
  }

  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return url;
    const ct = (res.headers.get('Content-Type') || '').toLowerCase();
    if (!ct.includes('html') && !ct.includes('text')) {
      return url;
    }
    const html = await res.text();
    const contentUrl = extractContentUrlFromViewerHtml(html, res.url || url);
    return contentUrl || url;
  } catch (err) {
    console.warn('[EDMS] 解包檢視器網址失敗，改用原網址:', url, err);
    return url;
  }
}

function simplifySubject(rawSubject) {
  let s = String(rawSubject || '')
    .replace(/\r?\n/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  s = s.replace(
    /^(?:茲?檢送|謹?檢送|謹?檢陳|檢陳|函送|函轉|轉知|有關|為辦理|本府辦理|本局辦理|敬請|惠請|奉交下)\s*/,
    ''
  );
  s = s.replace(/[（(]\s*(?:詳?如附件\d*|附件如文|詳附件\d*|如文)\s*[）)]/g, '');
  s = s.replace(
    /[，,、；;。]?\s*(?:請\s*查照(?:辦理|轉知|惠辦|見復|備查|並轉知所屬)?|請\s*卓參|請\s*鑒核|請\s*核示|請\s*惠予協助|請\s*轉知所屬|請\s*配合辦理|請\s*照辦|復請\s*查照|希查照|如說明).*$/,
    ''
  );
  s = s.replace(/\s*(?:各?\s*[一二三四五六七八九十\d乙壹貳參]+\s*份)\s*$/, '');

  s = s.trim();
  if ((s.startsWith('「') && s.endsWith('」')) || (s.startsWith('『') && s.endsWith('』'))) {
    s = s.slice(1, -1).trim();
  }

  s = s.replace(/[，,、；;。：:]+$/g, '').trim();
  return sanitizeSegment(s, 36);
}

function extractAttachmentHintsFromText(docText) {
  const hints = [];
  const normalized = toHalfWidthDigits(docText);
  const attachLineMatch = normalized.match(/附\s*件\s*[：:]\s*([^\r\n]+)/);
  if (!attachLineMatch) return hints;

  const line = attachLineMatch[1];
  const filePattern = /([^\s（(）)、，,;；]+\.[a-zA-Z0-9]{2,5})/g;
  let match = filePattern.exec(line);
  while (match) {
    const extMatch = match[1].match(/(\.[a-zA-Z0-9]{2,5})$/);
    if (extMatch) {
      hints.push({
        originalName: match[1],
        ext: extMatch[1].toLowerCase()
      });
    }
    match = filePattern.exec(line);
  }
  return hints;
}

function parseOfficialDocument(docText, topMeta) {
  const normalized = toHalfWidthDigits(docText || '');

  let rocDate = '';
  let dateSource = 'default';
  const dateMatch = normalized.match(
    /發\s*文\s*日\s*期\s*[：:]\s*(?:中華民國\s*)?(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/
  );
  if (dateMatch) {
    const y = dateMatch[1].padStart(3, '0');
    const m = dateMatch[2].padStart(2, '0');
    const d = dateMatch[3].padStart(2, '0');
    rocDate = `${y}${m}${d}`;
    dateSource = '發文日期';
  } else if (topMeta?.shortcutTooltip) {
    const tipDate = toHalfWidthDigits(topMeta.shortcutTooltip).match(/來文日期\s*(\d{1,2})\/(\d{1,2})/);
    if (tipDate) {
      const now = new Date();
      const tipMonth = Number(tipDate[1]);
      const currentMonth = now.getMonth() + 1;
      const year = tipMonth > currentMonth + 1 ? now.getFullYear() - 1 : now.getFullYear();
      const y = String(year - 1911).padStart(3, '0');
      rocDate = `${y}${tipDate[1].padStart(2, '0')}${tipDate[2].padStart(2, '0')}`;
      dateSource = '來文日期(備援)';
    }
  }
  if (!rocDate) {
    rocDate = getTodayRocDate();
    dateSource = '今日日期(備援)';
  }

  let docNumber = '';
  let docNumberSource = 'default';
  const numMatch = normalized.match(/發\s*文\s*字\s*號\s*[：:]\s*([^\r\n]+)/);
  if (numMatch) {
    docNumber = sanitizeSegment(numMatch[1].replace(/\s+/g, ''), 50);
    docNumberSource = '來文發文字號';
  } else if (topMeta?.shortcutTooltip) {
    const tipNum = toHalfWidthDigits(topMeta.shortcutTooltip).match(/來文[：:]\s*([^\s\r\n]+)/);
    if (tipNum) {
      docNumber = sanitizeSegment(tipNum[1], 50);
      docNumberSource = '來文編號(備援)';
    }
  }
  if (!docNumber && topMeta?.showDocTypeText) {
    const recNum = topMeta.showDocTypeText.match(/文號\s*(\d+)/);
    if (recNum) {
      docNumber = recNum[1];
      docNumberSource = '本府收文文號(備援)';
    }
  }
  if (!docNumber && topMeta?.gdocPk) {
    docNumber = sanitizeSegment(topMeta.gdocPk, 50);
    docNumberSource = '本府收文文號(備援)';
  }
  if (!docNumber) {
    docNumber = '未偵測文號';
  }

  let fullSubject = '';
  const subjectMatch = normalized.match(
    /主\s*旨\s*[：:]\s*([\s\S]*?)(?=\r?\n\s*(?:說\s*明|正\s*本|副\s*本|抄\s*本|擬\s*辦|決\s*行)\s*[：:]|$)/
  );
  if (subjectMatch) {
    fullSubject = subjectMatch[1].replace(/\r?\n/g, '').replace(/\s+/g, ' ').trim();
  } else if (topMeta?.showSubjectText) {
    fullSubject = topMeta.showSubjectText.replace(/^擬辦\s*[：:]\s*/, '').trim();
  }

  const summary = simplifySubject(fullSubject) || '公文摘要';
  const attachmentHints = extractAttachmentHintsFromText(normalized);

  const rawFiles = Array.isArray(topMeta?.files) ? topMeta.files : [];
  let attachCounter = 0;

  const files = rawFiles.map((file, index) => {
    const label = String(file.label || '').trim();
    const isMainDoc =
      file.kind === 'main' ||
      (file.kind !== 'attachment' && /本文/i.test(label) && !/附件/i.test(label));
    let attachIndex = 0;
    let hintExt = file.hintExt && /^\.[a-zA-Z0-9]{1,8}$/.test(file.hintExt)
      ? file.hintExt.toLowerCase()
      : '.pdf';

    if (!isMainDoc) {
      attachCounter += 1;
      attachIndex = attachCounter;
      const hint = attachmentHints[attachIndex - 1];
      if (hint?.ext && !file.hintExt) {
        hintExt = hint.ext;
      }
    }

    let cleanAttachTag = '';
    if (!isMainDoc) {
      const rawTag = file.attachTag || label || `附件${attachIndex}`;
      const labelExtMatch = rawTag.match(/(\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|zip|rar|7z|jpe?g|png|gif|tif|bmp|txt|csv))$/i);
      if (labelExtMatch) {
        cleanAttachTag = rawTag.slice(0, -labelExtMatch[1].length).trim() || `附件${attachIndex}`;
        if (!file.hintExt && hintExt === '.pdf') {
          hintExt = labelExtMatch[1].toLowerCase();
        }
      } else {
        cleanAttachTag = rawTag;
      }
    }

    return {
      id: `file-${index}`,
      kind: isMainDoc ? 'main' : 'attachment',
      label: label || (isMainDoc ? '本文pdf' : `附件${attachIndex}`),
      attachTag: cleanAttachTag,
      url: file.url,
      rawFilename: file.rawFilename || '',
      hintExt,
      selected: true
    };
  });

  return {
    rocDate,
    dateSource,
    docNumber,
    docNumberSource,
    fullSubject,
    summary,
    files,
    hasDocText: Boolean(docText && docText.trim().length > 0)
  };
}

function buildNames(parsed) {
  const date = sanitizeSegment(parsed.rocDate, 12) || getTodayRocDate();
  const num = sanitizeSegment(parsed.docNumber, 50) || '文號';
  const summary = sanitizeSegment(parsed.summary, 60) || '公文摘要';

  const folderName = `${date}_${summary}`;
  const docName = `${date}_${num}_${summary}`;
  const attachments = parsed.files
    .filter((f) => f.kind === 'attachment')
    .map((f, idx) => `${date}_${num}_${sanitizeSegment(f.attachTag || `附件${idx + 1}`, 30)}`);

  if (attachments.length === 0) {
    attachments.push(`${date}_${num}_附件1`);
  }

  return { folderName, docName, attachments };
}

// ============================================================================
// 跨頁框 DOM 擷取（支援 EDMS 編輯頁/全版檢視頁 與 ODIS 查詢頁/獨立本文頁）與面板注入
// ============================================================================

async function extractFilesFromEdmsTreeView(tabId, frameId) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      world: 'MAIN',
      func: () => {
        const files = [];
        const tree =
          typeof window.$find === 'function'
            ? window.$find('ctl00_MainContent_ucDoc_Manage_RadTreeView_Manage')
            : null;
        if (!tree || typeof tree.get_allNodes !== 'function') {
          return files;
        }

        const allNodes = tree.get_allNodes() || [];
        for (const node of allNodes) {
          const text = String(node.get_text?.() || '').trim();
          const val = String(node.get_value?.() || '').trim();
          const attrsObj = {};
          try {
            const attrColl = node.get_attributes?.();
            if (attrColl && typeof attrColl._data === 'object' && attrColl._data) {
              Object.assign(attrsObj, attrColl._data);
            }
          } catch {
            // ignore
          }

          const isFileLabel = /(?:本文|附件)/i.test(text);
          const candidateValues = [
            attrsObj.FileName,
            attrsObj.filename,
            attrsObj.PathFile,
            attrsObj.pathFile,
            attrsObj.FilePath,
            attrsObj.filePath,
            attrsObj.Url,
            attrsObj.url,
            ...Object.values(attrsObj),
            val
          ]
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .filter(Boolean);

          let rawPath = candidateValues.find((v) =>
            /Editor_LIB_Viewer_File|PathFile=|\/FKEditor\/|\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|zip|rar|7z|jpe?g|png|gif|tif|bmp|txt|csv)$/i.test(
              v
            )
          );

          if (!rawPath && isFileLabel && typeof attrsObj.PathFile === 'string' && attrsObj.PathFile.trim()) {
            rawPath = `/FKEditor/Editor_LIB_Viewer_File?PathFile=${encodeURIComponent(attrsObj.PathFile.trim())}`;
          }

          if (rawPath && (isFileLabel || /Editor_LIB_Viewer_File|PathFile=/i.test(rawPath))) {
            try {
              const absoluteUrl = new URL(rawPath, window.location.origin).href;
              files.push({
                label: text || '附件',
                url: absoluteUrl,
                rawFilename: rawPath
              });
            } catch {
              // ignore invalid URL
            }
          }
        }
        return files;
      }
    });
    return Array.isArray(res?.result) ? res.result : [];
  } catch (err) {
    console.warn('[EDMS] 讀取文稿總管 RadTreeView 失敗:', err);
    return [];
  }
}

async function extractDocumentData(tabId, clickedFrameId) {
  let frameSnapshots = [];
  try {
    const allResults = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        const isFrameset = Boolean(document.querySelector('frameset') && !document.body);
        const bodyText = document.body ? document.body.innerText : '';
        const href = window.location.href || '';
        const params = new URLSearchParams(window.location.search || '');
        const gdocPk = params.get('GDOC_PK') || '';

        const result = {
          url: href,
          isFrameset,
          viewportArea: (window.innerWidth || 0) * (window.innerHeight || 0),
          bodyText,
          edocIframeText: '',
          showDocTypeText: document.getElementById('showDocType')?.innerText?.trim() || '',
          showSubjectText: document.getElementById('showSubject')?.innerText?.trim() || '',
          shortcutTooltip:
            document.querySelector('#MainContent_EDocShortCutArea .tooltiptext')?.innerText?.trim() || '',
          gdocPk,
          hasRadTreeView: Boolean(document.getElementById('ctl00_MainContent_ucDoc_Manage_RadTreeView_Manage')),
          edmsFiles: [],
          odisFiles: []
        };

        // 1. EDMS: 來文 iframe 內文
        const edocIframe = document.getElementById('MainContent_EDOC_Area');
        if (edocIframe) {
          try {
            result.edocIframeText = edocIframe.contentDocument?.body?.innerText || '';
          } catch {
            // 跨來源 iframe 由 allFrames 其他頁框補齊
          }
        }

        // 2. EDMS (002): 浮動捷徑區附件按鈕
        const attNodes = document.querySelectorAll(
          '#MainContent_EDocAttShortCutArea .docShortCutAttContentFormat'
        );
        attNodes.forEach((node) => {
          const rawPath = node.getAttribute('filename') || '';
          const label =
            node.getAttribute('ctooltip') ||
            node.querySelector('.tooltiptext')?.textContent?.trim() ||
            '';
          if (rawPath) {
            try {
              const absoluteUrl = new URL(rawPath, window.location.origin).href;
              result.edmsFiles.push({ label, url: absoluteUrl, rawFilename: rawPath });
            } catch {
              // ignore
            }
          }
        });

        // 3. EDMS (003): 文稿總管「來文」節點 tooltip 備援
        if (!result.shortcutTooltip && result.hasRadTreeView) {
          const treeNodes = document.querySelectorAll(
            '#ctl00_MainContent_ucDoc_Manage_RadTreeView_Manage .rtIn[title]'
          );
          for (const el of treeNodes) {
            const txt = (el.textContent || '').trim();
            const title = (el.getAttribute('title') || '').trim();
            if (/來文[：:]/.test(txt) || /來文日期/.test(title)) {
              result.shortcutTooltip = `${txt}\n${title}`.trim();
              break;
            }
          }
        }

        // 4. ODIS (001): USER_SHOW_EATTFILE.aspx 下拉選單 (#DL_EattList) 與下載按鈕
        const eattSelect = document.getElementById('DL_EattList');
        if (eattSelect) {
          const dlBtn = document.getElementById('btn_EattDownload');
          const onclickStr = dlBtn?.getAttribute('onclick') || '';
          const govFkMatch = onclickStr.match(/fEatt_Download\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
          const govFk = govFkMatch ? govFkMatch[1] : (params.get('GOV_FK') || '');

          const classifyOdisFile = (fileName, seq) => {
            const extMatch = fileName.match(/(\.[a-zA-Z0-9]{1,8})$/);
            const hintExt = extMatch ? extMatch[1].toLowerCase() : '.pdf';
            if (/_print\.[a-zA-Z0-9]+$/i.test(fileName)) {
              return { kind: 'main', label: '本文pdf', attachTag: '', hintExt };
            }
            const attMatch = fileName.match(/_ATTACH(\d+)\.[a-zA-Z0-9]+$/i);
            if (attMatch) {
              return {
                kind: 'attachment',
                label: `附件${attMatch[1]}`,
                attachTag: `附件${attMatch[1]}`,
                hintExt
              };
            }
            return {
              kind: 'attachment',
              label: `附件${seq}`,
              attachTag: `附件${seq}`,
              hintExt
            };
          };

          let attSeq = 0;
          Array.from(eattSelect.options || []).forEach((opt) => {
            const pk = String(opt.value || '').trim();
            const fileName = String(opt.text || '').trim();
            if (!pk || !fileName) return;
            if (!/_print\./i.test(fileName)) attSeq += 1;
            const info = classifyOdisFile(fileName, attSeq);
            const relUrl = `USER_LIST_EATT_DownLoad.ashx?cGOV_FK=${encodeURIComponent(govFk)}&cGDOC_PK=${encodeURIComponent(pk)}&cEATT_FileName=${encodeURIComponent(fileName)}`;
            try {
              const absoluteUrl = new URL(relUrl, window.location.href).href;
              result.odisFiles.push({
                ...info,
                url: absoluteUrl,
                rawFilename: fileName
              });
            } catch {
              // ignore
            }
          });
        }

        // 5. ODIS 備援: UltraWebMenuEATT 選單上的 igurl 屬性
        if (result.odisFiles.length === 0) {
          const igNodes = document.querySelectorAll('[igurl]');
          let attSeq = 0;
          igNodes.forEach((node) => {
            const rawUrl = (node.getAttribute('igurl') || '').trim();
            if (!rawUrl || /GDMS_Viewdi\.aspx/i.test(rawUrl)) return;
            const textName = (node.textContent || '').trim() || rawUrl.split('/').pop() || '';
            const extMatch = rawUrl.match(/(\.[a-zA-Z0-9]{1,8})(?:\?|$)/);
            const hintExt = extMatch ? extMatch[1].toLowerCase() : '.pdf';
            const isMain = /_print\./i.test(rawUrl) || /本文/i.test(textName);
            if (!isMain) attSeq += 1;
            const attMatch = rawUrl.match(/_ATTACH(\d+)\./i);
            const tag = isMain ? '' : (attMatch ? `附件${attMatch[1]}` : `附件${attSeq}`);
            try {
              const absoluteUrl = new URL(rawUrl, window.location.href).href;
              result.odisFiles.push({
                kind: isMain ? 'main' : 'attachment',
                label: isMain ? '本文pdf' : tag,
                attachTag: tag,
                url: absoluteUrl,
                rawFilename: textName || rawUrl,
                hintExt
              });
            } catch {
              // ignore
            }
          });
        }

        return result;
      }
    });
    frameSnapshots = (allResults || []).filter((entry) => entry?.result);
  } catch (err) {
    console.warn('[EDMS] 全頁框掃描失敗:', err);
  }

  const topMeta = {
    edocIframeText: '',
    showDocTypeText: '',
    showSubjectText: '',
    shortcutTooltip: '',
    gdocPk: '',
    files: []
  };

  let treeFrameId = null;
  let odisFrameId = null;
  let topIsFrameset = false;
  let largestContentFrame = { frameId: 0, area: -1 };

  for (const entry of frameSnapshots) {
    const r = entry.result;
    if (entry.frameId === 0) {
      topIsFrameset = Boolean(r.isFrameset);
    }
    if (!r.isFrameset && r.viewportArea > largestContentFrame.area) {
      largestContentFrame = { frameId: entry.frameId, area: r.viewportArea };
    }
    if (!topMeta.showDocTypeText && r.showDocTypeText) topMeta.showDocTypeText = r.showDocTypeText;
    if (!topMeta.showSubjectText && r.showSubjectText) topMeta.showSubjectText = r.showSubjectText;
    if (!topMeta.shortcutTooltip && r.shortcutTooltip) topMeta.shortcutTooltip = r.shortcutTooltip;
    if (!topMeta.edocIframeText && r.edocIframeText) topMeta.edocIframeText = r.edocIframeText;
    if (!topMeta.gdocPk && r.gdocPk) topMeta.gdocPk = r.gdocPk;

    if (r.hasRadTreeView && treeFrameId === null) {
      treeFrameId = entry.frameId;
    }
    if (Array.isArray(r.edmsFiles) && r.edmsFiles.length > 0 && topMeta.files.length === 0) {
      topMeta.files = r.edmsFiles;
    }
    if (Array.isArray(r.odisFiles) && r.odisFiles.length > 0) {
      odisFrameId = entry.frameId;
      if (topMeta.files.length === 0) {
        topMeta.files = r.odisFiles;
      }
    }
  }

  // EDMS (003) 備援：若浮動捷徑區無檔案但頁面有文稿總管 RadTreeView，讀取執行期節點資料
  if (topMeta.files.length === 0 && treeFrameId !== null) {
    const treeFiles = await extractFilesFromEdmsTreeView(tabId, treeFrameId);
    if (treeFiles.length > 0) {
      topMeta.files = treeFiles;
    }
  }

  const scoreDocText = (txt) => {
    const s = String(txt || '');
    if (!s) return 0;
    let score = 0;
    if (/發\s*文\s*日\s*期\s*[：:]/.test(s)) score += 4;
    if (/發\s*文\s*字\s*號\s*[：:]/.test(s)) score += 4;
    if (/主\s*旨\s*[：:]/.test(s)) score += 2;
    if (/受\s*文\s*者\s*[：:]/.test(s)) score += 1;
    return score;
  };

  const clickedEntry = frameSnapshots.find((e) => e.frameId === clickedFrameId);
  const candidates = [];
  if (clickedEntry?.result?.bodyText) {
    candidates.push({ text: clickedEntry.result.bodyText, priority: 3 });
  }
  if (topMeta.edocIframeText) {
    candidates.push({ text: topMeta.edocIframeText, priority: 2 });
  }
  for (const entry of frameSnapshots) {
    if (entry.result?.bodyText) {
      candidates.push({ text: entry.result.bodyText, priority: 1 });
    }
  }

  let bestDocText = '';
  let bestScore = 0;
  let bestPriority = -1;
  for (const c of candidates) {
    const sc = scoreDocText(c.text);
    if (sc > bestScore || (sc > 0 && sc === bestScore && c.priority > bestPriority)) {
      bestScore = sc;
      bestPriority = c.priority;
      bestDocText = c.text;
    }
  }

  if (!bestDocText) {
    bestDocText = clickedEntry?.result?.bodyText || topMeta.edocIframeText || '';
  }

  let panelFrameId = 0;
  if (topIsFrameset) {
    if (odisFrameId !== null) {
      panelFrameId = odisFrameId;
    } else if (largestContentFrame.frameId > 0) {
      panelFrameId = largestContentFrame.frameId;
    } else if (typeof clickedFrameId === 'number' && clickedFrameId > 0) {
      panelFrameId = clickedFrameId;
    }
  }

  const parsed = parseOfficialDocument(bestDocText, topMeta);
  parsed._panelFrameId = panelFrameId;
  return parsed;
}

async function ensureContentPanelInjected(tabId, targetFrameId = 0) {
  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [targetFrameId] },
    files: ['content-panel.js']
  });
}

async function handleOpenPanel(tabId, frameId) {
  try {
    const parsed = await extractDocumentData(tabId, frameId);
    const targetFrameId = typeof parsed._panelFrameId === 'number' ? parsed._panelFrameId : 0;
    await ensureContentPanelInjected(tabId, targetFrameId);
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [targetFrameId] },
      func: (data) => {
        window.__EDMS_DOC_HELPER__?.openPanel(data);
      },
      args: [parsed]
    });
  } catch (err) {
    console.error('[EDMS] 開啟面板失敗:', err);
  }
}

async function handleQuickCopy(tabId, frameId, mode) {
  try {
    const parsed = await extractDocumentData(tabId, frameId);
    const targetFrameId = typeof parsed._panelFrameId === 'number' ? parsed._panelFrameId : 0;
    const names = buildNames(parsed);
    let textToCopy = '';
    let label = '';

    if (mode === 'folder') {
      textToCopy = names.folderName;
      label = '資料夾名稱';
    } else if (mode === 'doc') {
      textToCopy = names.docName;
      label = '本文檔名';
    } else {
      textToCopy = names.attachments.join('\n');
      label = names.attachments.length > 1 ? `附件檔名 (${names.attachments.length}筆)` : '附件檔名';
    }

    await ensureContentPanelInjected(tabId, targetFrameId);
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [targetFrameId] },
      func: (text, msg) => {
        window.__EDMS_DOC_HELPER__?.copyText(text, msg);
      },
      args: [textToCopy, `已複製${label}：${textToCopy.split('\n')[0]}`]
    });
  } catch (err) {
    console.error('[EDMS] 快速複製失敗:', err);
  }
}

async function handleQuickDownloadAll(tabId, frameId) {
  try {
    const parsed = await extractDocumentData(tabId, frameId);
    const targetFrameId = typeof parsed._panelFrameId === 'number' ? parsed._panelFrameId : 0;
    await ensureContentPanelInjected(tabId, targetFrameId);

    if (!parsed.files.length) {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [targetFrameId] },
        func: () => {
          window.__EDMS_DOC_HELPER__?.showToast(
            '此頁面未偵測到本文或附件下載連結，請先確認已開啟公文編輯頁或電子檔案頁。',
            'error'
          );
        }
      });
      return;
    }

    const names = buildNames(parsed);
    let attachIdx = 0;
    const items = parsed.files.map((file) => {
      if (file.kind === 'main') {
        return {
          url: file.url,
          baseName: names.docName,
          fallbackExt: file.hintExt || '.pdf'
        };
      }
      attachIdx += 1;
      const tag = sanitizeSegment(file.attachTag || `附件${attachIdx}`, 30);
      return {
        url: file.url,
        baseName: `${sanitizeSegment(parsed.rocDate, 12)}_${sanitizeSegment(parsed.docNumber, 50)}_${tag}`,
        fallbackExt: file.hintExt || '.pdf'
      };
    });

    const result = await executeBatchDownload(
      {
        folderName: names.folderName,
        useSubfolder: true,
        items
      },
      tabId
    );

    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [targetFrameId] },
      func: (count, folder) => {
        window.__EDMS_DOC_HELPER__?.showToast(
          `已開始下載 ${count} 個檔案至資料夾「${folder}」`,
          'success'
        );
      },
      args: [result.startedCount, names.folderName]
    });
  } catch (err) {
    console.error('[EDMS] 一鍵下載全部失敗:', err);
  }
}

// ============================================================================
// 自製下載與自動保留副檔名 (chrome.downloads + onDeterminingFilename)
// ============================================================================

let pendingQueue = Promise.resolve();

function withPendingLock(fn) {
  const next = pendingQueue.then(fn, fn);
  pendingQueue = next.catch(() => {});
  return next;
}

async function getPendingDownloads() {
  const data = await chrome.storage.session.get(STORAGE_KEY_PENDING);
  const now = Date.now();
  const list = Array.isArray(data[STORAGE_KEY_PENDING]) ? data[STORAGE_KEY_PENDING] : [];
  return list.filter((item) => now - item.createdAt < PENDING_TTL_MS);
}

async function addPendingDownloads(entries) {
  return withPendingLock(async () => {
    const existing = await getPendingDownloads();
    await chrome.storage.session.set({
      [STORAGE_KEY_PENDING]: [...existing, ...entries]
    });
  });
}

async function consumePendingDownload(url, finalUrl) {
  return withPendingLock(async () => {
    const list = await getPendingDownloads();
    const idx = list.findIndex(
      (entry) => entry.url === url || (finalUrl && entry.url === finalUrl)
    );
    if (idx === -1) return null;

    const [matched] = list.splice(idx, 1);
    await chrome.storage.session.set({ [STORAGE_KEY_PENDING]: list });
    return matched;
  });
}

function resolveExtension(originalFilename, mime, fallbackExt) {
  const nameMatch = String(originalFilename || '').match(/(\.[a-zA-Z0-9]{1,8})$/);
  if (nameMatch) {
    const ext = nameMatch[1].toLowerCase();
    if (!IGNORED_SERVER_EXTS.has(ext)) {
      return ext;
    }
  }

  const cleanMime = String(mime || '').split(';')[0].trim().toLowerCase();
  if (cleanMime && MIME_EXT_MAP[cleanMime]) {
    return MIME_EXT_MAP[cleanMime];
  }

  if (fallbackExt && /^\.[a-zA-Z0-9]{1,8}$/.test(fallbackExt)) {
    return fallbackExt.toLowerCase();
  }
  return '.pdf';
}

chrome.downloads.onDeterminingFilename.addListener((downloadItem, suggest) => {
  if (downloadItem.byExtensionId !== chrome.runtime.id) {
    return;
  }

  (async () => {
    try {
      const matched = await consumePendingDownload(downloadItem.url, downloadItem.finalUrl);
      if (!matched) {
        suggest();
        return;
      }

      const ext = resolveExtension(downloadItem.filename, downloadItem.mime, matched.fallbackExt);
      const safeBase = sanitizeSegment(matched.baseName, 110) || 'document';
      const safeFolder = matched.useSubfolder ? sanitizeSegment(matched.folderName, 80) : '';

      const targetFilename = safeFolder ? `${safeFolder}/${safeBase}${ext}` : `${safeBase}${ext}`;
      suggest({
        filename: targetFilename,
        conflictAction: 'uniquify'
      });
    } catch (err) {
      console.error('[EDMS] 重新命名下載檔案失敗，改用預設檔名:', err);
      suggest();
    }
  })();

  return true;
});

async function executeBatchDownload(payload, tabId) {
  const { folderName = '', useSubfolder = true, items = [] } = payload || {};
  if (!Array.isArray(items) || items.length === 0) {
    return { startedCount: 0, failedCount: 0 };
  }

  const now = Date.now();
  const entries = [];

  for (const item of items) {
    if (!item?.url) continue;
    const resolvedUrl = await resolveViewerUrlIfNeeded(item.url);
    entries.push({
      url: resolvedUrl,
      folderName: sanitizeSegment(folderName, 80),
      baseName: sanitizeSegment(item.baseName, 110),
      useSubfolder: Boolean(useSubfolder),
      fallbackExt: item.fallbackExt || '.pdf',
      tabId,
      createdAt: now
    });
  }

  if (entries.length === 0) {
    return { startedCount: 0, failedCount: 0 };
  }

  await addPendingDownloads(entries);

  let startedCount = 0;
  let failedCount = 0;
  let lastDownloadId = null;

  for (const entry of entries) {
    try {
      const downloadId = await chrome.downloads.download({
        url: entry.url,
        conflictAction: 'uniquify',
        saveAs: false
      });
      if (typeof downloadId === 'number') {
        lastDownloadId = downloadId;
      }
      startedCount += 1;
    } catch (err) {
      console.error('[EDMS] 啟動下載失敗:', entry.url, err);
      failedCount += 1;
    }
    if (entries.length > 1) {
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
  }

  if (lastDownloadId !== null) {
    try {
      await chrome.storage.session.set({ [STORAGE_KEY_LAST_DOWNLOAD]: lastDownloadId });
    } catch (err) {
      console.warn('[EDMS] 記錄最後下載項目 ID 失敗:', err);
    }
  }

  return { startedCount, failedCount, lastDownloadId };
}

// ============================================================================
// 本機 Native Messaging 批次下載與存檔（支援任意磁碟路徑與檔案總管定位）
// ============================================================================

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
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return '.pdf';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return '.zip';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return '.png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return '.jpg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return '.gif';
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return '.doc';
  return '';
}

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

const NATIVE_CHUNK_BYTES = 512 * 1024;

function uint8ArrayToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, sub);
  }
  return btoa(binary);
}

function createNativePortSession() {
  const port = chrome.runtime.connectNative(NATIVE_HOST_NAME);
  let pendingResolve = null;
  let pendingReject = null;
  let disconnected = false;
  let disconnectReason = '';

  port.onMessage.addListener((msg) => {
    if (pendingResolve) {
      const resolve = pendingResolve;
      pendingResolve = null;
      pendingReject = null;
      resolve(msg);
    }
  });

  port.onDisconnect.addListener(() => {
    disconnected = true;
    disconnectReason = chrome.runtime.lastError?.message || '本機連線已中斷';
    if (pendingReject) {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject(new Error(disconnectReason));
    }
  });

  return {
    isDisconnected() {
      return disconnected;
    },
    request(payload) {
      if (disconnected) {
        return Promise.reject(new Error(disconnectReason || '本機連線已中斷'));
      }
      return new Promise((resolve, reject) => {
        pendingResolve = resolve;
        pendingReject = reject;
        try {
          port.postMessage(payload);
        } catch (err) {
          pendingResolve = null;
          pendingReject = null;
          reject(err);
        }
      });
    },
    close() {
      if (!disconnected) {
        disconnected = true;
        try {
          port.disconnect();
        } catch {
          // ignore
        }
      }
    }
  };
}

async function saveBufferViaNativeChunks(session, meta, buffer) {
  const startRes = await session.request({
    action: 'save_file_start',
    parentDir: meta.parentDir,
    useSubfolder: meta.useSubfolder,
    subfolderName: meta.subfolderName,
    baseName: meta.baseName,
    ext: meta.ext
  });

  if (!startRes?.ok || !startRes.uploadId) {
    throw new Error(startRes?.error || '初始化本機分塊寫檔失敗');
  }

  const uploadId = startRes.uploadId;
  const bytes = new Uint8Array(buffer);

  try {
    for (let offset = 0; offset < bytes.length; offset += NATIVE_CHUNK_BYTES) {
      const slice = bytes.subarray(offset, Math.min(offset + NATIVE_CHUNK_BYTES, bytes.length));
      const chunkRes = await session.request({
        action: 'save_file_chunk',
        uploadId,
        base64: uint8ArrayToBase64(slice)
      });
      if (!chunkRes?.ok) {
        throw new Error(chunkRes?.error || '寫入檔案分塊失敗');
      }
    }

    const finishRes = await session.request({
      action: 'save_file_finish',
      uploadId
    });
    if (!finishRes?.ok) {
      throw new Error(finishRes?.error || '完成本機寫檔失敗');
    }
    return finishRes;
  } catch (err) {
    if (!session.isDisconnected()) {
      try {
        await session.request({ action: 'save_file_abort', uploadId });
      } catch {
        // ignore abort failure
      }
    }
    throw err;
  }
}

async function executeNativeBatchDownload(payload) {
  const { parentDir = '', folderName = '', useSubfolder = true, items = [] } = payload || {};
  if (!parentDir) {
    throw new Error('未指定目標母資料夾路徑');
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { successCount: 0, failedCount: 0, errors: [] };
  }

  let session = createNativePortSession();
  let successCount = 0;
  let failedCount = 0;
  let savedFilePath = '';
  let savedDirPath = '';
  const errors = [];

  try {
    const safeFolder = sanitizeSegment(folderName, 80);

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item?.url) continue;

      if (session.isDisconnected()) {
        session = createNativePortSession();
      }

      try {
        const { response, buffer, magicExt } = await fetchResolvedFileBuffer(item.url);
        const ext = resolveExtensionFromResponse(response, item.fallbackExt, magicExt);
        const safeBase = sanitizeSegment(item.baseName, 110) || `document_${i + 1}`;

        const res = await saveBufferViaNativeChunks(
          session,
          {
            parentDir,
            useSubfolder: Boolean(useSubfolder),
            subfolderName: safeFolder,
            baseName: safeBase,
            ext
          },
          buffer
        );

        successCount += 1;
        if (!savedFilePath && res.savedFilePath) {
          savedFilePath = res.savedFilePath;
        }
        if (res.savedDirPath) {
          savedDirPath = res.savedDirPath;
        }
      } catch (err) {
        const reason = err?.message || '未知錯誤';
        console.error('[EDMS] 本機寫檔發生錯誤:', item.url, err);
        errors.push(`${item.baseName || `檔案${i + 1}`}：${reason}`);
        failedCount += 1;
      }
    }
  } finally {
    session.close();
  }

  return {
    successCount,
    failedCount,
    savedFilePath,
    savedDirPath,
    displayPath: savedDirPath || parentDir,
    errors
  };
}
