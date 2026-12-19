import { App, Modal, Notice, Platform, Plugin, PluginSettingTab, Setting, requestUrl } from "obsidian";

type Provider = "free" | "mw" | "cambridge";
interface Settings { provider: Provider; mwApiKey: string }
interface Definition { part: string; text: string; examples: string[]; note?: string }
interface WordData { word: string; phonetic?: string; definitions: Definition[]; audios: string[] }
const DEFAULTS: Settings = { provider: "free", mwApiKey: "" };
const CAMBRIDGE_ZHT_URL = "https://dictionary.cambridge.org/zht/%E8%A9%9E%E5%85%B8/%E8%8B%B1%E8%AA%9E-%E6%BC%A2%E8%AA%9E-%E7%B9%81%E9%AB%94/";

export default class DictionaryLookupPlugin extends Plugin {
  settings: Settings = { ...DEFAULTS };

  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    this.addSettingTab(new DictionarySettingsTab(this.app, this));
    this.registerEvent(this.app.workspace.on("editor-menu", (menu, editor) => {
      const selection = editor.getSelection().trim();
      if (selection) menu.addItem(item => item.setTitle("查詢網路字典").setIcon("book-open").onClick(() => void this.lookup(selection)));
    }));
    this.addCommand({ id: "lookup-selection", name: "查詢選取文字", editorCallback: editor => {
      const selection = editor.getSelection().trim();
      if (selection) void this.lookup(selection); else new Notice("請先選取一個英文單字。");
    }});
  }

  async lookup(input: string) {
    const word = input.trim().split(/\s+/)[0].replace(/^[^\p{L}]+|[^\p{L}'-]+$/gu, "");
    if (!word) { new Notice("請選取有效的英文單字。"); return; }
    if (this.settings.provider === "cambridge") {
      const url = `${CAMBRIDGE_ZHT_URL}${encodeURIComponent(word.toLowerCase())}`;
      if (!Platform.isMobile) {
        const modal = new DictionaryModal(this.app, word);
        modal.open();
        modal.showIframe(url);
        return;
      }
      new Notice("手機版不支援內嵌劍橋網頁，已自動改用 Free Dictionary API 查詢。");
      const modal = new DictionaryModal(this.app, word);
      modal.open();
      try {
        const data = await fetchFree(word);
        modal.show(data, url);
      } catch (error) {
        modal.showError(error instanceof Error ? error.message : "查詢失敗，請稍後再試。", url);
      }
      return;
    }
    if (this.settings.provider === "mw" && !this.settings.mwApiKey.trim()) {
      new Notice("請先到外掛設定填入 Merriam-Webster API Key。"); return;
    }
    const modal = new DictionaryModal(this.app, word);
    modal.open();
    try {
      const data = this.settings.provider === "free" ? await fetchFree(word) : await fetchMw(word, this.settings.mwApiKey.trim());
      modal.show(data);
    } catch (error) {
      modal.showError(error instanceof Error ? error.message : "查詢失敗，請稍後再試。");
    }
  }

  async saveSettings() { await this.saveData(this.settings); }
}

async function fetchFree(word: string): Promise<WordData> {
  const response = await requestUrl({ url: `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}` });
  if (response.status < 200 || response.status >= 300) throw new Error("找不到這個單字，或字典服務暫時無法使用。");
  const entries = response.json as any[];
  const definitions: Definition[] = [];
  const audios: string[] = [];
  let phonetic: string | undefined;
  for (const entry of entries) {
    phonetic ??= entry.phonetic;
    for (const p of entry.phonetics ?? []) {
      if (!phonetic && p.text) phonetic = p.text;
      if (p.audio) audios.push(p.audio.startsWith("//") ? `https:${p.audio}` : p.audio);
    }
    for (const meaning of entry.meanings ?? []) for (const d of meaning.definitions ?? [])
      definitions.push({ part: meaning.partOfSpeech ?? "", text: d.definition, examples: d.example ? [d.example] : [] });
  }
  return { word, phonetic, definitions, audios: [...new Set(audios)] };
}

async function fetchMw(word: string, key: string): Promise<WordData> {
  const response = await requestUrl({ url: `https://www.dictionaryapi.com/api/v3/references/collegiate/json/${encodeURIComponent(word)}?key=${encodeURIComponent(key)}` });
  if (response.status < 200 || response.status >= 300) throw new Error("Merriam-Webster 查詢失敗，請確認 API Key 與網路連線。");
  const rawEntries = response.json as any[];
  const objectEntries = rawEntries.filter(entry => entry && typeof entry === "object");
  const suggestions = rawEntries.filter((entry): entry is string => typeof entry === "string");
  if (!objectEntries.length) {
    const hint = suggestions.length ? ` 你是想找：${suggestions.slice(0, 5).join("、")}？` : "";
    throw new Error(`找不到這個單字，請確認拼字或 API Key 對應的字典產品。${hint}`);
  }
  // Prefer exact headword matches so compound entries (e.g. "test-drive") do not
  // pollute definitions or pronunciation buttons for the queried word.
  const exactEntries = objectEntries.filter(entry => isExactMwEntry(entry, word));
  const targetEntries = exactEntries.length ? exactEntries : objectEntries;

  const definitions: Definition[] = [], audios: string[] = [];
  let phonetic: string | undefined;
  for (const entry of targetEntries) {
    phonetic ??= entry.hwi?.prs?.[0]?.mw;
    for (const pr of entry.hwi?.prs ?? []) {
      const audio = pr.sound?.audio;
      if (audio) audios.push(mwAudioUrl(audio));
    }
    const basePart = entry.fl ?? "";
    const entryDefs: Definition[] = [];
    // MW nests sense/example tuples in def[].sseq; pair each `vis` example and
    // `uns` usage note with its own sense instead of flattening the data.
    for (const defBlock of entry.def ?? []) {
      const part = defBlock?.vd || basePart;
      collectMwSenses(defBlock?.sseq ?? [], part, entryDefs);
    }
    for (const example of entry.suppl?.examples ?? []) {
      const text = stripMwMarkup(example.t ?? "");
      if (text && !entryDefs.some(d => d.examples.includes(text))) {
        entryDefs.push({ part: basePart, text: "", examples: [text] });
      }
    }
    // Use shortdef only as a fallback when no structured senses were extracted,
    // avoiding duplicate entries whose shortdef omits examples and formatting.
    if (!entryDefs.length) {
      for (const short of entry.shortdef ?? []) {
        const text = stripMwMarkup(short);
        if (text && !entryDefs.some(d => d.text === text)) entryDefs.push({ part: basePart, text, examples: [] });
      }
    }
    definitions.push(...entryDefs);
  }
  if (!definitions.length && !audios.length) throw new Error("找不到這個單字，請確認拼字或 API Key 對應的字典產品。");
  return { word, phonetic, definitions, audios: [...new Set(audios)] };
}

function isExactMwEntry(entry: any, word: string): boolean {
  const normalized = word.toLowerCase();
  const metaId = String(entry.meta?.id ?? "").replace(/:\d+$/, "").toLowerCase();
  const hw = String(entry.hwi?.hw ?? "").replace(/\*/g, "").toLowerCase();
  return metaId === normalized || hw === normalized;
}

function collectMwSenses(value: any, part: string, output: Definition[]) {
  if (!Array.isArray(value)) return;
  if (value[0] === "sense" && value[1] && typeof value[1] === "object") {
    const sense = value[1];
    appendMwSense(sense.dt ?? [], part, output);
    if (sense.sdsense?.dt) {
      const prefix = sense.sdsense.sd ? `${stripMwMarkup(sense.sdsense.sd)}: ` : "";
      appendMwSense(sense.sdsense.dt, part, output, prefix);
    }
    return;
  }
  // Binding substitute (`bs`) wraps a sense object: ["bs", { sense: { ... } }]
  if (value[0] === "bs" && value[1]?.sense && typeof value[1].sense === "object") {
    collectMwSenses(["sense", value[1].sense], part, output);
    return;
  }
  for (const child of value) collectMwSenses(child, part, output);
}

function appendMwSense(dt: any[], part: string, output: Definition[], prefix = "") {
  const texts: string[] = [];
  const examples: string[] = [];
  const notes: string[] = [];
  for (const item of dt) {
    if (!Array.isArray(item)) continue;
    const [tag, payload] = item;
    if (tag === "text" && typeof payload === "string") {
      const cleaned = stripMwMarkup(payload);
      if (cleaned) texts.push(cleaned);
    } else if (tag === "vis" && Array.isArray(payload)) {
      for (const ex of payload) {
        const cleaned = stripMwMarkup(ex?.t ?? "");
        if (cleaned) examples.push(cleaned);
      }
    } else if (tag === "uns" && Array.isArray(payload)) {
      for (const unsGroup of payload) {
        if (!Array.isArray(unsGroup)) continue;
        for (const sub of unsGroup) {
          if (!Array.isArray(sub)) continue;
          if (sub[0] === "text" && typeof sub[1] === "string") {
            const note = stripMwMarkup(sub[1]);
            if (note) notes.push(note);
          } else if (sub[0] === "vis" && Array.isArray(sub[1])) {
            for (const ex of sub[1]) {
              const cleaned = stripMwMarkup(ex?.t ?? "");
              if (cleaned) examples.push(cleaned);
            }
          }
        }
      }
    }
  }
  const uniqueExamples = [...new Set(examples)];
  const text = `${prefix}${texts.join(" ")}`.trim();
  const note = notes.join("；") || undefined;
  if (text || uniqueExamples.length || note) {
    output.push({ part, text, examples: uniqueExamples, note });
  }
}

function stripMwMarkup(value: string): string {
  return value
    .replace(/\{bc\}/g, ": ")
    .replace(/\{ldquo\}|\{rdquo\}/g, '"')
    // Preserve display text inside cross-reference and link tokens
    .replace(/\{(?:a_link|d_link|i_link|et_link|mat|sx|dxt)\|([^}|]+)[^}]*\}/g, "$1")
    // Strip remaining formatting/metadata tags
    .replace(/\{[^}]+\}/g, "")
    .replace(/~/g, "")
    .replace(/\s+/g, " ")
    .replace(/^:\s*/, "")
    .trim();
}
function mwAudioUrl(file: string): string {
  const folder = file.startsWith("bix")
    ? "bix"
    : file.startsWith("gg")
      ? "gg"
      : /^[^a-zA-Z]/.test(file)
        ? "number"
        : file[0];
  return `https://media.merriam-webster.com/audio/prons/en/us/mp3/${folder}/${file}.mp3`;
}

class DictionaryModal extends Modal {
  constructor(app: App, private word: string) { super(app); }
  onOpen() { this.modalEl.addClass("dictionary-lookup-modal"); this.titleEl.setText(`字典：${this.word}`); this.showLoading(); }
  showLoading() { this.contentEl.empty(); this.contentEl.createEl("p", { text: "正在查詢…" }); }
  showError(message: string, externalUrl?: string) {
    this.contentEl.empty();
    this.contentEl.createEl("p", { text: message });
    if (externalUrl) {
      const btn = this.contentEl.createEl("button", { text: "在瀏覽器開啟劍橋詞典", cls: "dictionary-audio-button" });
      btn.addEventListener("click", () => window.open(externalUrl, "_blank", "noopener"));
    }
  }
  showIframe(url: string) {
    this.modalEl.addClass("dictionary-lookup-modal-iframe");
    this.contentEl.empty();
    const toolbar = this.contentEl.createDiv({ cls: "dictionary-iframe-toolbar" });
    toolbar.createEl("span", { text: "若頁面無法載入或顯示受限，可改用外部瀏覽器開啟。", cls: "dictionary-iframe-hint" });
    const openBtn = toolbar.createEl("button", { text: "在瀏覽器開啟", cls: "dictionary-audio-button" });
    openBtn.addEventListener("click", () => window.open(url, "_blank", "noopener"));
    this.contentEl.createEl("iframe", {
      cls: "dictionary-iframe",
      attr: {
        src: url,
        title: `Cambridge Dictionary: ${this.word}`,
        sandbox: "allow-forms allow-scripts allow-same-origin allow-popups",
      },
    });
  }
  show(data: WordData, externalUrl?: string) {
    this.contentEl.empty();
    const header = this.contentEl.createDiv({ cls: "dictionary-header" });
    header.createEl("h2", { text: data.word });
    if (data.phonetic) header.createEl("div", { text: data.phonetic, cls: "dictionary-phonetic" });
    const audioControls = header.createDiv({ cls: "dictionary-audio-controls" });
    for (const [i, url] of data.audios.entries()) {
      const button = audioControls.createEl("button", { text: `播放發音${data.audios.length > 1 ? ` ${i + 1}` : ""}`, cls: "dictionary-audio-button" });
      button.addEventListener("click", () => void playPronunciation(url, data.word));
    }
    if (externalUrl) {
      const extBtn = audioControls.createEl("button", { text: "在瀏覽器開啟劍橋詞典", cls: "dictionary-audio-button" });
      extBtn.addEventListener("click", () => window.open(externalUrl, "_blank", "noopener"));
    }
    if (!data.audios.length) header.createEl("div", { text: "此單字沒有音檔", cls: "dictionary-no-audio" });
    const section = this.contentEl.createDiv({ cls: "dictionary-meanings" });
    section.createEl("h3", { text: "釋義與例句" });
    if (!data.definitions.length) section.createEl("p", { text: "沒有找到釋義。" });
    data.definitions.slice(0, 40).forEach((definition, i) => {
      const card = section.createDiv({ cls: "dictionary-definition" });
      const top = card.createDiv({ cls: "dictionary-definition-heading" });
      top.createEl("span", { text: String(i + 1), cls: "dictionary-definition-number" });
      if (definition.part) top.createEl("span", { text: definition.part, cls: "dictionary-part-of-speech" });
      if (definition.text) card.createEl("div", { text: definition.text, cls: "dictionary-definition-text" });
      if (definition.note) card.createEl("div", { text: `用法：${definition.note}`, cls: "dictionary-note" });
      if (definition.examples.length) {
        const example = card.createDiv({ cls: "dictionary-example" });
        example.createEl("span", { text: "例句", cls: "dictionary-example-label" });
        for (const text of definition.examples) {
          example.createEl("div", { text, cls: "dictionary-example-item" });
        }
      }
    });
  }
  onClose() { this.modalEl.removeClass("dictionary-lookup-modal-iframe"); this.contentEl.empty(); }
}

async function playPronunciation(url: string, word: string) {
  try {
    // Fetch through Obsidian's native request layer. This avoids mobile WebView
    // restrictions on directly loading cross-origin audio URLs.
    const response = await requestUrl({ url });
    if (response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response.status}`);
    const blob = new Blob([response.arrayBuffer], { type: "audio/mpeg" });
    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    audio.addEventListener("ended", () => URL.revokeObjectURL(objectUrl), { once: true });
    audio.addEventListener("error", () => URL.revokeObjectURL(objectUrl), { once: true });
    await audio.play();
  } catch (error) {
    console.error("Dictionary pronunciation playback failed", error, url);
    if (typeof window.speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined") {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = "en-US";
      window.speechSynthesis.speak(utterance);
      new Notice("字典音檔無法取得，已改用裝置內建語音發音。");
      return;
    }
    const detail = error instanceof Error ? error.message : String(error);
    new Notice(`音檔播放失敗：${detail.slice(0, 100)}`);
  }
}

class DictionarySettingsTab extends PluginSettingTab {
  constructor(app: App, private plugin: DictionaryLookupPlugin) { super(app, plugin); }
  display() {
    const { containerEl } = this; containerEl.empty(); containerEl.createEl("h2", { text: "Dictionary Lookup" });
    new Setting(containerEl).setName("字典來源").setDesc("選擇用來查詢單字的模式或 API。").addDropdown(dropdown => dropdown
      .addOption("free", "Free Dictionary API（免 Key，桌機／手機）")
      .addOption("mw", "Merriam-Webster Collegiate API（需 Key，桌機／手機）")
      .addOption("cambridge", "Cambridge 劍橋英漢雙解（內嵌 iframe，僅限桌機）")
      .setValue(this.plugin.settings.provider)
      .onChange(async value => { this.plugin.settings.provider = value as Provider; await this.plugin.saveSettings(); this.display(); }));
    if (this.plugin.settings.provider === "mw") new Setting(containerEl).setName("Merriam-Webster API Key").setDesc("需先申請 Collegiate Dictionary API Key；Key 儲存在此 Vault 的外掛設定檔。").addText(text => text
      .setPlaceholder("輸入 API Key")
      .setValue(this.plugin.settings.mwApiKey)
      .onChange(async value => { this.plugin.settings.mwApiKey = value.trim(); await this.plugin.saveSettings(); }));
    if (this.plugin.settings.provider === "cambridge") {
      containerEl.createEl("p", { text: "桌機版會直接在視窗內嵌開啟 Cambridge 英語-漢語（繁體）雙解詞典頁面；若同步設定至手機版使用，會自動改用 Free Dictionary API 查詢並提供外部瀏覽器開啟按鈕。" });
    } else {
      containerEl.createEl("p", { text: "發音由 API 提供音檔並在裝置上播放；若某詞沒有音檔，會顯示提示。" });
    }
  }
}
