import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appLink, localDay, openTodos, parseTodo, readSpooldownFile, sortTodos, uniqueById, type SpooldownFile } from "../src/files";

const id = "1f0c2f3a-5b1d-4c8e-9a51-0d6b7c1e2f30";
const frontmatter = { id, title: "Kitchen quote", schema: "spooldown.note/v1", created: "2026-12-17T09:15:00Z", updated: "2026-12-17T09:17:00Z" };
const note = readSpooldownFile("a/Kitchen quote.md", frontmatter) as SpooldownFile;

describe("which files count", () => {
	it("reads a note and a topic", () => {
		expect(note).toMatchObject({ kind: "note", id, title: "Kitchen quote", created: Date.UTC(2026, 11, 17, 9, 15) });
		expect(readSpooldownFile("t.md", { ...frontmatter, schema: "spooldown.topic/v2" })?.kind).toBe("topic");
	});
	it("uses the file name when there is no title, and 0 for a date it can't read", () => {
		expect(readSpooldownFile("a/b c.md", { id, schema: "spooldown.note/v1", created: "soon" })).toMatchObject({ title: "b c", created: 0 });
	});
	it.each([
		["no front matter", "a.md", undefined],
		["another schema", "a.md", { ...frontmatter, schema: "other.note/v1" }],
		["a digest", "a.md", { ...frontmatter, schema: "spooldown.digest/v1" }],
		["an id that isn't a UUID", "a.md", { ...frontmatter, id: "record?x=1" }],
		["a sample note", "a.md", { ...frontmatter, source: "sample" }],
		["an edited copy", "Kitchen quote (edited 2026-12-18 1012).md", frontmatter],
	])("leaves out %s", (_, path, matter) => {
		expect(readSpooldownFile(path, matter)).toBeNull();
	});
	it("keeps the newer of two files with one id", () => {
		const newer = { ...note, path: "b.md", updated: note.updated + 1 };
		expect(uniqueById([note, newer])).toEqual([newer]);
		expect(uniqueById([newer, note])).toEqual([newer]);
	});
});

it("links to the app with a lower-case id", () => {
	const upper = readSpooldownFile("a.md", { ...frontmatter, id: id.toUpperCase() }) as SpooldownFile;
	expect(appLink(upper)).toBe(`spooldown://note/${id}`);
	expect(appLink({ ...note, kind: "topic" })).toBe(`spooldown://topic/${id}`);
});

describe("to-dos", () => {
	it.each([
		["Action items", "(due 2026-12-20)"], ["待办事项", "（截止 2026-12-20）"], ["待辦事項", "（截止 2026-12-20）"],
		["ToDo", "（期限 2026-12-20）"], ["Tareas", "(vence el 2026-12-20)"], ["To-dos", "(fällig 2026-12-20)"],
		["Tâches", "(échéance\u00a0: 2026-12-20)"], ["할 일", "(기한 2026-12-20)"], ["Tarefas", "(prazo: 2026-12-20)"],
		["Attività", "(scadenza 2026-12-20)"],
	])("reads them under %s", (heading, due) => {
		const markdown = `# T\n\n## ${heading}\n\n- [ ] Call the bank — **Ana** ${due}\n- [x] Done\n\n## Next\n\n- [ ] Not a to-do\n`;
		expect(openTodos(note, markdown)).toEqual([{ task: "Call the bank", owner: "Ana", due: "2026-12-20", line: 4, note }]);
	});
	it("reads files with Windows line endings", () => {
		expect(openTodos(note, "## Action items\r\n\r\n- [ ] One\r\n")).toMatchObject([{ task: "One", line: 2 }]);
	});
	it("leaves other brackets and dashes in the task", () => {
		expect(parseTodo("Book the room (the big one) — today")).toEqual({ task: "Book the room (the big one) — today", owner: null, due: null });
	});
	it("puts due dates first, then the newest note", () => {
		const older = { ...note, created: 1 };
		const todo = (task: string, due: string | null, from = note) => ({ task, owner: null, due, line: 0, note: from });
		const sorted = sortTodos([todo("old", null, older), todo("new", null), todo("late", "2027-01-01"), todo("soon", "2026-12-20")]);
		expect(sorted.map((item) => item.task)).toEqual(["soon", "late", "new", "old"]);
	});
	it("knows today in local time", () => {
		expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
	});
});

it("has every to-do heading the app uses", () => {
	// Kept in step by hand with NoteLabels.swift, in another repo. When that repo is next to this one, compare them.
	let swift = "";
	try {
		swift = readFileSync("../spooldown-ios/Packages/SpooldownCore/Sources/SpooldownCore/Markdown/NoteLabels.swift", "utf8");
	} catch {
		return;
	}
	const headings = [...swift.matchAll(/actionItems: "([^"]+)"/g)].map((match) => match[1]);
	expect(headings.length).toBeGreaterThanOrEqual(10);
	for (const heading of headings) expect(openTodos(note, `## ${heading}\n- [ ] x`), heading).toHaveLength(1);
});

it("the test vault is there", () => {
	expect(readdirSync("e2e-tests/vault/Spooldown/notes/2026/12")).toHaveLength(5);
});
