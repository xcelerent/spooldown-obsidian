/**
 * What the plugin knows about the Markdown files Spooldown writes. No Obsidian imports, so it can be tested on its own.
 * The format is NoteRenderer.swift and NoteLabels.swift in the app.
 */

export type Kind = "note" | "topic";

export interface SpooldownFile {
	kind: Kind;
	/** UUID, lower case, as in the app's links. */
	id: string;
	path: string;
	title: string;
	summary: string;
	/** Milliseconds; 0 when the file has no readable date. */
	created: number;
	updated: number;
}

export interface Todo {
	task: string;
	owner: string | null;
	/** yyyy-MM-dd */
	due: string | null;
	line: number;
	note: SpooldownFile;
}

const SCHEMAS: Record<string, Kind> = { "spooldown.note": "note", "spooldown.topic": "topic" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** The copy Spooldown keeps of a file that was edited elsewhere. It has the same id as the real one. */
const EDITED_COPY = / \(edited \d{4}-\d{2}-\d{2} \d{4}\)\.md$/;

/** The "Action items" heading in each language the app writes it in (NoteLabels.swift). */
const TODO_HEADINGS = new Set([
	"Action items", "待办事项", "待辦事項", "ToDo", "Tareas", "To-dos", "Tâches", "할 일", "Tarefas", "Attività",
]);

function text(value: unknown): string {
	return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function time(value: unknown): number {
	const ms = value instanceof Date ? value.getTime() : Date.parse(text(value));
	return Number.isNaN(ms) ? 0 : ms;
}

/** A Spooldown note or topic, or null for any other file, "(edited …)" copies and the app's sample notes. */
export function readSpooldownFile(path: string, frontmatter: Record<string, unknown> | null | undefined): SpooldownFile | null {
	if (!frontmatter || EDITED_COPY.test(path)) return null;
	const kind = SCHEMAS[text(frontmatter["schema"]).split("/")[0] ?? ""];
	const id = text(frontmatter["id"]).toLowerCase();
	if (!kind || !UUID.test(id) || text(frontmatter["source"]) === "sample") return null;
	const fileName = path.split("/").pop() ?? path;
	return {
		kind,
		id,
		path,
		title: text(frontmatter["title"]) || fileName.replace(/\.md$/, ""),
		summary: text(frontmatter["summary"]),
		created: time(frontmatter["created"]),
		updated: time(frontmatter["updated"]),
	};
}

export const recordLink = "spooldown://record";

export function appLink(file: SpooldownFile): string {
	return `spooldown://${file.kind}/${file.id}`;
}

/**
 * The open to-dos under a note's "Action items" heading. Check boxes elsewhere, in an imported note's own text for
 * example, aren't on the app's to-do list, so they are left out.
 */
export function openTodos(note: SpooldownFile, markdown: string): Todo[] {
	const todos: Todo[] = [];
	let inTodos = false;
	markdown.split(/\r?\n/).forEach((content, line) => {
		const heading = /^#{1,6}\s+(.*?)\s*$/.exec(content);
		if (heading) {
			inTodos = content.startsWith("## ") && TODO_HEADINGS.has(heading[1] ?? "");
			return;
		}
		const item = inTodos ? /^- \[ \] (.+)$/.exec(content) : null;
		if (item?.[1]) todos.push({ ...parseTodo(item[1]), line, note });
	});
	return todos;
}

/** "Call the bank — **Ana** (due 2026-12-20)", with the due label in any of the app's languages. */
export function parseTodo(source: string): Pick<Todo, "task" | "owner" | "due"> {
	let task = source.trim();
	let due: string | null = null;
	let owner: string | null = null;
	const dueMatch = /\s*[(（][^()（）]*?(\d{4}-\d{2}-\d{2})[)）]$/.exec(task);
	if (dueMatch?.[1]) {
		due = dueMatch[1];
		task = task.slice(0, dueMatch.index);
	}
	const ownerMatch = / — \*\*([^*]+)\*\*$/.exec(task);
	if (ownerMatch?.[1]) {
		owner = ownerMatch[1];
		task = task.slice(0, ownerMatch.index);
	}
	return { task: task.trim(), owner, due };
}

/** One file per id: two files can share one for a while when two devices sync. The last updated wins. */
export function uniqueById(files: SpooldownFile[]): SpooldownFile[] {
	const byId = new Map<string, SpooldownFile>();
	for (const file of files) {
		const key = `${file.kind}/${file.id}`;
		const known = byId.get(key);
		if (!known || file.updated > known.updated) byId.set(key, file);
	}
	return [...byId.values()];
}

/** Due dates first, the earliest at the top; then the newest note. */
export function sortTodos(todos: Todo[]): Todo[] {
	return [...todos].sort((a, b) => {
		if (a.due !== b.due) {
			if (!a.due) return 1;
			if (!b.due) return -1;
			return a.due < b.due ? -1 : 1;
		}
		return b.note.created - a.note.created || a.line - b.line;
	});
}

/** Today as yyyy-MM-dd in the device's own time zone. */
export function localDay(now: Date): string {
	const two = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
