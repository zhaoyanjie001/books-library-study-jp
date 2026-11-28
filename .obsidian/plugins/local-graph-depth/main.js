"use strict";

const { Plugin, PluginSettingTab, Setting } = require("obsidian");

const VIEW_TYPE = "localgraph";
const OBSIDIAN_DEFAULT_DEPTH = 1;
const MIN_DEPTH = 1;
const MAX_DEPTH = 5;
const DEFAULT_SETTINGS = { depth: 2, collapseControls: true };

module.exports = class LocalGraphDepthPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.addSettingTab(new LocalGraphDepthSettingTab(this.app, this));

    // Each pane is touched at most once, so changes you make by hand always stick.
    this.handled = new WeakSet();

    this.app.workspace.onLayoutReady(() => {
      // Panes restored from the workspace keep their saved state.
      for (const leaf of this.localGraphLeaves()) this.handled.add(leaf);
      this.registerEvent(
        this.app.workspace.on("layout-change", () => this.applyDefaults())
      );
    });
  }

  async applyDefaults() {
    for (const leaf of this.localGraphLeaves()) {
      if (this.handled.has(leaf)) continue;

      const current = this.readOptions(leaf);
      // A view still initialising has no options; retry on the next layout change.
      if (!current) continue;

      this.handled.add(leaf);

      const options = {};
      // Only lift Obsidian's own default, never a depth carried in with the view.
      if (
        this.settings.depth !== OBSIDIAN_DEFAULT_DEPTH &&
        current.localJumps === OBSIDIAN_DEFAULT_DEPTH
      ) {
        options.localJumps = this.settings.depth;
      }
      if (this.settings.collapseControls) options.close = true;

      if (Object.keys(options).length > 0) await this.writeOptions(leaf, options);
    }
  }

  // Changing the setting is an explicit request, so it overrides open panes too.
  async applyDepthToOpenGraphs(depth) {
    for (const leaf of this.localGraphLeaves()) {
      await this.writeOptions(leaf, { localJumps: depth });
    }
  }

  readOptions(leaf) {
    const view = leaf.view;
    if (!view || typeof view.getState !== "function") return null;
    const state = view.getState();
    return state && state.options ? state.options : null;
  }

  // The view forwards state.options to the graph engine, which drives the same
  // controls the user sees. Only the keys passed here are touched.
  async writeOptions(leaf, options) {
    const view = leaf.view;
    if (!view || typeof view.getState !== "function") return;
    const state = view.getState();
    if (!state || !state.options) return;
    await view.setState(
      Object.assign({}, state, { options }),
      { history: false }
    );
  }

  localGraphLeaves() {
    return this.app.workspace.getLeavesOfType(VIEW_TYPE);
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
};

class LocalGraphDepthSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Default depth")
      .setDesc(
        "Depth for local graphs. Applies to open panes as well as new ones."
      )
      .addSlider((slider) =>
        slider
          .setLimits(MIN_DEPTH, MAX_DEPTH, 1)
          .setValue(this.plugin.settings.depth)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.depth = value;
            await this.plugin.saveSettings();
            await this.plugin.applyDepthToOpenGraphs(value);
          })
      );

    new Setting(containerEl)
      .setName("Collapse the graph controls")
      .setDesc(
        "Hide the settings panel when a local graph opens. The gear icon brings it back."
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.collapseControls)
          .onChange(async (value) => {
            this.plugin.settings.collapseControls = value;
            await this.plugin.saveSettings();
          })
      );
  }
}

/* nosourcemap */