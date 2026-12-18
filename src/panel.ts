import { ItemView, Keymap, Platform, WorkspaceLeaf, setIcon } from "obsidian";
import type SpooldownPlugin from "./main";
import { localDay, openTodos, recordLink, sortTodos, uniqueById, type SpooldownFile, type Todo } from "./files";

export const PANEL_VIEW = "spooldown-panel";
const NOTES_SHOWN = 20;
const MORE = 30;

interface Contents {
	todos: Todo[];
	topics: SpooldownFile[];
	notes: SpooldownFile[];
}

/** Method names must not clash with the ones Obsidian keeps on every view, such as `open`: they are not in its types. */
export class SpooldownPanel extends ItemView {
	private todosShown = MORE;
	private topicsShown = MORE;
	private refreshRun = 0;

	constructor(leaf: WorkspaceLeaf, private readonly plugin: SpooldownPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return PANEL_VIEW;
	}

	getDisplayText(): string {
		return "Spooldown";
	}

	getIcon(): string {
		return "audio-lines";
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass("spooldown-panel");
		await this.refresh();
	}

	/** Reads the vault again and draws the panel. A newer refresh overtakes one that is still reading. */
	async refresh(): Promise<void> {
		const run = ++this.refreshRun;
		const contents = await this.readVault();
		if (run === this.refreshRun) this.drawContents(contents);
	}

	private async readVault(): Promise<Contents> {
		const files = uniqueById(this.plugin.spooldownFiles());
		const notes = files.filter((file) => file.kind === "note").sort((a, b) => b.created - a.created);
		const topics = files.filter((file) => file.kind === "topic").sort((a, b) => b.updated - a.updated);
		const todos: Todo[] = [];
		for (const note of notes) {
			const file = this.app.vault.getFileByPath(note.path);
			// Obsidian already knows which files have an open check box, so only those are read.
			const items = file ? this.app.metadataCache.getFileCache(file)?.listItems : undefined;
			if (!file || !items?.some((item) => item.task === " ")) continue;
			todos.push(...openTodos(note, await this.app.vault.cachedRead(file)));
		}
		return { todos: sortTodos(todos), topics, notes };
	}

	private drawContents({ todos, topics, notes }: Contents): void {
		const root = this.contentEl;
		const scroll = root.scrollTop;
		root.empty();

		if (Platform.isIosApp) {
			const record = root.createEl("button", { cls: "mod-cta spooldown-record" });
			setIcon(record.createSpan(), "mic");
			record.createSpan({ text: "Record in Spooldown" });
			record.addEventListener("click", () => this.plugin.openApp(recordLink));
		}

		if (notes.length === 0 && topics.length === 0) {
			this.drawEmpty(root);
			return;
		}

		const todoList = this.section(root, "To-dos", todos.length);
		if (todos.length > 0) {
			root.createEl("p", { cls: "spooldown-hint", text: "Tick these off in Spooldown: ticks made here don't reach the app." });
		}
		const today = localDay(new Date());
		const list = todoList(todos.length > 0 ? null : "No open to-dos.");
		for (const todo of todos.slice(0, this.todosShown)) {
			const details: string[] = [];
			if (todo.due) details.push(todo.due < today ? `Overdue ${todo.due}` : `Due ${todo.due}`);
			if (todo.owner) details.push(todo.owner);
			details.push(todo.note.title);
			const row = this.row(list, todo.task, details.join(" · "), todo.note, todo.line);
			if (todo.due && todo.due < today) row.addClass("is-overdue");
		}
		this.more(root, todos.length - this.todosShown, () => (this.todosShown += MORE));

		const topicList = this.section(root, "Topics", topics.length)(topics.length > 0 ? null : "No topics yet.");
		for (const topic of topics.slice(0, this.topicsShown)) this.row(topicList, topic.title, topic.summary, topic);
		this.more(root, topics.length - this.topicsShown, () => (this.topicsShown += MORE));

		const noteList = this.section(root, "Recent notes", notes.length)(notes.length > 0 ? null : "No notes yet.");
		for (const note of notes.slice(0, NOTES_SHOWN)) {
			const day = note.created ? new Date(note.created).toLocaleDateString(undefined, { dateStyle: "medium" }) : "";
			this.row(noteList, note.title, [day, note.summary].filter(Boolean).join(" · "), note);
		}
		root.scrollTop = scroll;
	}

	private drawEmpty(root: HTMLElement): void {
		const empty = root.createDiv({ cls: "spooldown-empty" });
		empty.createEl("p", { text: "There are no Spooldown notes in this vault yet." });
		const how = empty.createEl("p");
		how.appendText("Spooldown is a separate iPhone and iPad app that turns recordings into notes. ");
		how.createEl("a", { text: "How to get its notes into your vault", href: "https://spooldown.app/obsidian-voice-notes/" });
	}

	/** Draws the heading now; the function it returns draws the list, or a line saying it's empty. */
	private section(root: HTMLElement, title: string, count: number): (emptyText: string | null) => HTMLElement {
		const heading = root.createEl("h4", { cls: "spooldown-heading", text: title });
		if (count > 0) heading.createSpan({ cls: "spooldown-count", text: String(count) });
		return (emptyText) => {
			if (emptyText) root.createEl("p", { cls: "spooldown-hint", text: emptyText });
			return root.createEl("ul", { cls: "spooldown-list" });
		};
	}

	private row(list: HTMLElement, title: string, details: string, file: SpooldownFile, line?: number): HTMLElement {
		const button = list.createEl("li").createEl("button", { cls: "spooldown-row" });
		button.createSpan({ cls: "spooldown-row-title", text: title });
		if (details) button.createSpan({ cls: "spooldown-row-details", text: details });
		button.addEventListener("click", (event) => {
			void this.openSource(file, line, event);
		});
		return button;
	}

	private more(root: HTMLElement, hidden: number, show: () => void): void {
		if (hidden <= 0) return;
		const button = root.createEl("button", { cls: "spooldown-more", text: `Show more (${hidden})` });
		button.addEventListener("click", () => {
			show();
			void this.refresh();
		});
	}

	private async openSource(target: SpooldownFile, line: number | undefined, event: MouseEvent): Promise<void> {
		const file = this.app.vault.getFileByPath(target.path);
		if (!file) return this.refresh();
		const leaf = this.app.workspace.getLeaf(Keymap.isModEvent(event));
		await leaf.openFile(file, line === undefined ? undefined : { eState: { line } });
	}
}
