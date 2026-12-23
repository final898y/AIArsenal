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
      title: '一鍵下載全部（自動建資料夾）',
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
    const list = await getPendingDownloads();
    const filtered = list.filter((item) => item.tabId !== tabId);
    if (filtered.length !== list.length) {
      await chrome.storage.session.set({ [STORAGE_KEY_PENDING]: filtered });
    }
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
          chrome.downloads.show(targetId);
          sendResponse({ ok: true, mode: 'item', downloadId: targetId });
        } else {
          chrome.downloads.showDefaultFolder();
          sendResponse({ ok: true, mode: 'default' });
        }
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
      const y = String(new Date().getFullYear() - 1911).padStart(3, '0');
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
  if (!docNumber && topMeta?.docTypeText) {
    const recNum = topMeta.docTypeText.match(/文號\s*(\d+)/);
    if (recNum) {
      docNumber = recNum[1];
      docNumberSource = '本府收文文號(備援)';
    }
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
    const isMainDoc = /本文/i.test(label) && !/附件/i.test(label);
    let attachIndex = 0;
    let hintExt = '.pdf';

    if (!isMainDoc) {
      attachCounter += 1;
      attachIndex = attachCounter;
      const hint = attachmentHints[attachIndex - 1];
      if (hint?.ext) {
        hintExt = hint.ext;
      }
    }

    return {
      id: `file-${index}`,
      kind: isMainDoc ? 'main' : 'attachment',
      label: label || (isMainDoc ? '本文pdf' : `附件${attachIndex}`),
      attachTag: isMainDoc ? '' : (label || `附件${attachIndex}`),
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
// 跨頁框 DOM 擷取與面板注入
// ============================================================================

async function extractDocumentData(tabId, clickedFrameId) {
  let clickedFrameText = '';

  if (clickedFrameId > 0) {
    try {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [clickedFrameId] },
        func: () => (document.body ? document.body.innerText : '')
      });
      clickedFrameText = res?.result || '';
    } catch (err) {
      console.warn('[EDMS] 讀取點擊頁框失敗，將改用備援掃描:', err);
    }
  }

  let topMeta = {
    edocIframeText: '',
    showDocTypeText: '',
    showSubjectText: '',
    shortcutTooltip: '',
    files: []
  };

  try {
    const [topRes] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: () => {
        const result = {
          edocIframeText: '',
          showDocTypeText: document.getElementById('showDocType')?.innerText?.trim() || '',
          showSubjectText: document.getElementById('showSubject')?.innerText?.trim() || '',
          shortcutTooltip:
            document.querySelector('#MainContent_EDocShortCutArea .tooltiptext')?.innerText?.trim() || '',
          files: []
        };

        const edocIframe = document.getElementById('MainContent_EDOC_Area');
        if (edocIframe) {
          try {
            result.edocIframeText = edocIframe.contentDocument?.body?.innerText || '';
          } catch {
            // 跨來源 iframe 改由後續 allFrames 處理
          }
        }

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
              result.files.push({ label, url: absoluteUrl, rawFilename: rawPath });
            } catch {
              // 忽略無效路徑
            }
          }
        });

        return result;
      }
    });
    if (topRes?.result) {
      topMeta = topRes.result;
    }
  } catch (err) {
    console.warn('[EDMS] 讀取主頁面資訊失敗:', err);
  }

  let bestDocText = '';
  const hasKeyFields = (txt) => /發\s*文\s*(?:日\s*期|字\s*號)|主\s*旨\s*[：:]/.test(txt || '');

  if (hasKeyFields(clickedFrameText)) {
    bestDocText = clickedFrameText;
  } else if (hasKeyFields(topMeta.edocIframeText)) {
    bestDocText = topMeta.edocIframeText;
  } else {
    try {
      const allResults = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => (document.body ? document.body.innerText : '')
      });
      for (const entry of allResults || []) {
        if (hasKeyFields(entry?.result)) {
          bestDocText = entry.result;
          break;
        }
      }
    } catch (err) {
      console.warn('[EDMS] 全頁框掃描失敗:', err);
    }
  }

  if (!bestDocText) {
    bestDocText = clickedFrameText || topMeta.edocIframeText || '';
  }

  return parseOfficialDocument(bestDocText, topMeta);
}

async function ensureContentPanelInjected(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    files: ['content-panel.js']
  });
}

async function handleOpenPanel(tabId, frameId) {
  try {
    const parsed = await extractDocumentData(tabId, frameId);
    await ensureContentPanelInjected(tabId);
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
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

    await ensureContentPanelInjected(tabId);
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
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
    await ensureContentPanelInjected(tabId);

    if (!parsed.files.length) {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [0] },
        func: () => {
          window.__EDMS_DOC_HELPER__?.showToast(
            '此頁面未偵測到本文或附件下載連結，請先確認已開啟公文編輯頁。',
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
      target: { tabId, frameIds: [0] },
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

async function getPendingDownloads() {
  const data = await chrome.storage.session.get(STORAGE_KEY_PENDING);
  const now = Date.now();
  const list = Array.isArray(data[STORAGE_KEY_PENDING]) ? data[STORAGE_KEY_PENDING] : [];
  return list.filter((item) => now - item.createdAt < PENDING_TTL_MS);
}

async function addPendingDownloads(entries) {
  const existing = await getPendingDownloads();
  await chrome.storage.session.set({
    [STORAGE_KEY_PENDING]: [...existing, ...entries]
  });
}

async function consumePendingDownload(url, finalUrl) {
  const list = await getPendingDownloads();
  const idx = list.findIndex(
    (entry) => entry.url === url || (finalUrl && entry.url === finalUrl)
  );
  if (idx === -1) return null;

  const [matched] = list.splice(idx, 1);
  await chrome.storage.session.set({ [STORAGE_KEY_PENDING]: list });
  return matched;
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