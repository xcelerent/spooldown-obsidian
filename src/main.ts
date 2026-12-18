import { EditorView } from "@codemirror/view";
import { Notice, Platform, Plugin, PluginSettingTab, Setting, TFile, debounce, editorInfoField, type App, type SettingDefinitionItem } from "obsidian";
import { appLink, readSpooldownFile, recordLink, type SpooldownFile } from "./files";
import { PANEL_VIEW, SpooldownPanel } from "./panel";

interface SpooldownSettings {
	warnOnEdit: boolean;
}

const DEFAULTS: SpooldownSettings = { warnOnEdit: true };

export default class SpooldownPlugin extends Plugin {
	settings: SpooldownSettings = { ...DEFAULTS };
	/** Files the edit warning was shown for since Obsidian started. */
	private readonly warned = new Set<string>();

	async onload(): Promise<void> {
		this.settings = { ...DEFAULTS, ...((await this.loadData()) as Partial<SpooldownSettings> | null) };
		this.addSettingTab(new SpooldownSettingTab(this.app, this));
		this.registerView(PANEL_VIEW, (leaf) => new SpooldownPanel(leaf, this));

		this.addRibbonIcon("audio-lines", "Open Spooldown panel", () => void this.openPanel());
		this.addCommand({ id: "open-panel", name: "Open panel", callback: () => void this.openPanel() });

		// The app is for iPhone and iPad, so its links are offered only there.
		if (Platform.isIosApp) {
			this.addRibbonIcon("mic", "Record in Spooldown", () => this.openApp(recordLink));
			this.addCommand({ id: "record", name: "Record", callback: () => this.openApp(recordLink) });
			this.addCommand({
				id: "open-in-app",
				name: "Open this note in the app",
				checkCallback: (checking) => {
					const file = this.app.workspace.getActiveFile();
					const target = file && this.spooldownFile(file);
					if (!target) return false;
					if (!checking) this.openApp(appLink(target));
					return true;
				},
			});
			this.registerEvent(
				this.app.workspace.on("file-menu", (menu, file) => {
					const target = file instanceof TFile ? this.spooldownFile(file) : null;
					if (!target) return;
					menu.addItem((item) =>
						item.setTitle("Open in Spooldown").setIcon("audio-lines").onClick(() => this.openApp(appLink(target))),
					);
				}),
			);
		}

		this.registerEditorExtension(
			EditorView.updateListener.of((update) => {
				// Only typing, deleting and the like: a file that Spooldown itself rewrites also changes the editor.
				const byUser = update.transactions.some(
					(change) => change.docChanged && ["input", "delete", "move", "undo", "redo"].some((kind) => change.isUserEvent(kind)),
				);
				const file = byUser ? update.state.field(editorInfoField, false)?.file : null;
				if (file) this.warnAboutEdit(file);
			}),
		);

		const refresh = debounce(() => this.refreshPanels(), 500, true);
		this.app.workspace.onLayoutReady(() => {
			this.registerEvent(this.app.metadataCache.on("resolved", refresh));
			this.registerEvent(this.app.metadataCache.on("changed", refresh));
			this.registerEvent(this.app.vault.on("delete", refresh));
			this.registerEvent(this.app.vault.on("rename", refresh));
			this.refreshPanels();
		});
	}

	spooldownFile(file: TFile): SpooldownFile | null {
		return readSpooldownFile(file.path, this.app.metadataCache.getFileCache(file)?.frontmatter);
	}

	spooldownFiles(): SpooldownFile[] {
		return this.app.vault
			.getMarkdownFiles()
			.map((file) => this.spooldownFile(file))
			.filter((file) => file !== null);
	}

	openApp(link: string): void {
		window.open(link);
	}

	private async openPanel(): Promise<void> {
		const { workspace } = this.app;
		const leaf = workspace.getLeavesOfType(PANEL_VIEW)[0] ?? workspace.getRightLeaf(false);
		if (!leaf) return;
		if (leaf.view.getViewType() !== PANEL_VIEW) await leaf.setViewState({ type: PANEL_VIEW, active: true });
		await workspace.revealLeaf(leaf);
	}

	private refreshPanels(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(PANEL_VIEW)) {
			if (leaf.view instanceof SpooldownPanel) void leaf.view.refresh();
		}
	}

	private warnAboutEdit(file: TFile): void {
		if (!this.settings.warnOnEdit || this.warned.has(file.path) || !this.spooldownFile(file)) return;
		this.warned.add(file.path);
		new Notice(
			"Changes made here don't go back to Spooldown. If the app rewrites this file, it keeps your version next to it. " +
				"To change the note itself, edit it in Spooldown.",
			10000,
		);
	}
}

const WARN_SETTING = {
	name: "Warn when I edit a Spooldown file",
	desc: "Shows a reminder, once per file until you restart Obsidian, that changes made here don't go back to the app.",
};

class SpooldownSettingTab extends PluginSettingTab {
	constructor(app: App, private readonly plugin: SpooldownPlugin) {
		super(app, plugin);
	}

	/** Obsidian 1.13 and later: it draws and saves the setting itself, and finds it in the settings search. */
	getSettingDefinitions(): SettingDefinitionItem<keyof SpooldownSettings>[] {
		return [{ ...WARN_SETTING, control: { type: "toggle", key: "warnOnEdit" } }];
	}

	/** Obsidian before 1.13. */
	display(): void {
		this.containerEl.empty();
		new Setting(this.containerEl)
			.setName(WARN_SETTING.name)
			.setDesc(WARN_SETTING.desc)
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.warnOnEdit).onChange(async (value) => {
					this.plugin.settings.warnOnEdit = value;
					await this.plugin.saveData(this.plugin.settings);
				}),
			);
	}
}
