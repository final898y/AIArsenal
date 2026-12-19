import {
  App,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
} from "obsidian";

interface DictionaryLookupSettings {
  searchUrl: string;
  openInObsidian: boolean;
}

const DEFAULT_SETTINGS: DictionaryLookupSettings = {
  searchUrl: "https://dictionary.cambridge.org/zht/dictionary/english/{query}",
  openInObsidian: true,
};

export default class DictionaryLookupPlugin extends Plugin {
  settings: DictionaryLookupSettings = { ...DEFAULT_SETTINGS };
  async onload() {
    await this.loadSettings();
    this.addSettingTab(new DictionaryLookupSettingTab(this.app, this));

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor) => {
        const selected = editor.getSelection().trim();
        if (!selected) return;
        menu.addItem((item) =>
          item
            .setTitle("查詢網路字典")
            .setIcon("book-open")
            .onClick(() => this.lookup(selected)),
        );
      }),
    );

    this.addCommand({
      id: "lookup-selection",
      name: "查詢選取文字",
      editorCallback: (editor) => {
        const selected = editor.getSelection().trim();
        if (!selected) new Notice("請先選取要查詢的文字。");
        else void this.lookup(selected);
      },
    });
  }

  async lookup(term: string) {
    const url = this.settings.searchUrl.replace(
      "{query}",
      encodeURIComponent(term),
    );
    if (!/^https:\/\//i.test(url)) {
      new Notice("字典網址必須使用 HTTPS。");
      return;
    }

    if (!this.settings.openInObsidian) {
      window.open(url, "_blank", "noopener");
      return;
    }

    try {
      const view = new DictionaryModal(this.app, term, url);
      view.open();
    } catch {
      window.open(url, "_blank", "noopener");
    }
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class DictionaryModal extends Modal {
  constructor(
    app: App,
    private term: string,
    private url: string,
  ) {
    super(app);
  }
  onOpen() {
    this.modalEl.addClass("dictionary-lookup-modal");
    this.titleEl.setText(`字典：${this.term}`);
    this.contentEl.empty();
    const fallback = this.contentEl.createEl("p");
    fallback.setText("若字典頁面無法顯示，請使用下方按鈕在瀏覽器開啟。");
    const openButton = this.contentEl.createEl("button", {
      text: "在瀏覽器開啟",
    });
    openButton.addEventListener("click", () =>
      window.open(this.url, "_blank", "noopener"),
    );
    const frame = this.contentEl.createEl("iframe", {
      attr: { src: this.url, title: `Dictionary result for ${this.term}` },
    });
    frame.setAttr(
      "sandbox",
      "allow-forms allow-scripts allow-same-origin allow-popups",
    );
    frame.style.width = "100%";
    frame.style.height = "65vh";
    frame.style.border = "0";
  }
  onClose() {
    this.contentEl.empty();
  }
}

class DictionaryLookupSettingTab extends PluginSettingTab {
  plugin: DictionaryLookupPlugin;
  constructor(app: App, plugin: DictionaryLookupPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Dictionary Lookup" });
    new Setting(containerEl)
      .setName("字典查詢網址")
      .setDesc("網址中以 {query} 代表查詢詞。請使用 HTTPS。")
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_SETTINGS.searchUrl)
          .setValue(this.plugin.settings.searchUrl)
          .onChange(async (value) => {
            this.plugin.settings.searchUrl =
              value.trim() || DEFAULT_SETTINGS.searchUrl;
            await this.plugin.saveSettings();
          }),
      );
    new Setting(containerEl)
      .setName("在 Obsidian 內開啟")
      .setDesc("以視窗載入字典頁；部分網站會禁止內嵌，屆時可改用瀏覽器開啟。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.openInObsidian)
          .onChange(async (value) => {
            this.plugin.settings.openInObsidian = value;
            await this.plugin.saveSettings();
          }),
      );
  }
}
