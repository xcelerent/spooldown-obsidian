import { mkdirSync } from "node:fs";
import { $, browser, expect } from "@wdio/globals";

/** Fictional notes for the pictures in the README and on the plugin's page (1200x800 and 900x1600). */
const note = (id: number, created: string, title: string, topic: string, summary: string, todos: string[]) => ({
	[`Spooldown/notes/${created.slice(0, 4)}/${created.slice(5, 7)}/${created.slice(0, 10)} ${created.slice(11, 13)}${created.slice(14, 16)} ${title}.md`]: `---
id: 00000000-0000-4000-8000-00000000000${id}
title: ${title}
created: ${created}:00Z
updated: ${created}:00Z
summary: "${summary}"
topics:
  - ${topic}
source: voice
schema: "spooldown.note/v1"
---

# ${title}

> ${summary}

## Action items

${todos.map((todo) => `- [ ] ${todo}`).join("\n")}

## Topics

- [${topic}](../../../topics/${encodeURIComponent(topic)}.md)
`,
});
const topic = (id: number, title: string, summary: string) => ({
	[`Spooldown/topics/${title}.md`]: `---
id: 00000000-0000-4000-9000-00000000000${id}
title: ${title}
created: 2026-12-0${id}T08:00:00Z
updated: 2026-12-1${id}T08:00:00Z
summary: "${summary}"
schema: "spooldown.topic/v1"
---

# ${title}

> ${summary}
`,
});
const vault = {
	...note(1, "2026-12-14T08:10", "Garden plan", "Garden", "Raised beds along the south fence.", ["Measure the south fence"]),
	...note(2, "2026-12-16T17:40", "Call with the school", "School fair", "Our class runs the book stall.", ["Ask three parents to help (due 2027-03-02)"]),
	...note(3, "2026-12-18T09:15", "Kitchen quote", "Kitchen renovation", "Ana's quote is in, and the work starts in March.", [
		"Sign the quote — **Sam** (due 2027-01-15)",
		"Choose the tiles (due 2027-01-31)",
	]),
	...topic(1, "Garden", "Two raised beds, planted in spring."),
	...topic(2, "School fair", "Book stall on 14 March."),
	...topic(3, "Kitchen renovation", "Quote received; work starts in March."),
};

describe("Pictures", () => {
	it("are taken of the panel next to a note", async () => {
		// The vault is the test run's own copy. Its settings folder isn't among the root's children, so the plugin stays.
		await browser.executeObsidian(async ({ app }, files) => {
			for (const child of [...app.vault.getRoot().children]) await app.vault.delete(child, true);
			for (const [path, text] of Object.entries(files)) {
				const folder = path.slice(0, path.lastIndexOf("/"));
				if (!app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder);
				await app.vault.create(path, text);
			}
		}, vault);
		const mobile = await browser.executeObsidian(async ({ app, obsidian }) => {
			const phone = obsidian.Platform.isMobile;
			if (phone) (obsidian.Platform as { isIosApp: boolean }).isIosApp = true;
			const internals = app as unknown as {
				plugins: Record<"disablePlugin" | "enablePlugin", (id: string) => Promise<void>>;
				internalPlugins: { getPluginById(id: string): { disable(): void } | null };
			};
			await internals.plugins.disablePlugin("spooldown");
			await internals.plugins.enablePlugin("spooldown");
			const file = app.vault.getFileByPath("Spooldown/notes/2026/12/2026-12-18 0915 Kitchen quote.md");
			if (!file) throw new Error("no sample note");
			const { setConfig } = app.vault as unknown as { setConfig(key: string, value: unknown): void };
			setConfig.call(app.vault, "propertiesInDocument", "hidden");
			setConfig.call(app.vault, "showInlineTitle", false);
			for (const type of ["backlink", "outgoing-link", "tag", "outline", "all-properties", "file-properties", "footnotes"]) app.workspace.detachLeavesOfType(type);
			for (const id of ["sync", "backlink", "outgoing-link", "tag-pane", "outline", "properties"]) internals.internalPlugins.getPluginById(id)?.disable();
			await app.workspace.getLeaf(false).openFile(file, { state: { mode: "preview" } });
			app.workspace.leftSplit.collapse();
			return phone;
		});
		await browser.executeObsidianCommand("spooldown:open-panel");
		await expect($(".spooldown-panel li:nth-child(4)")).toBeDisplayed();
		await browser.waitUntil(async () => (await $(".spooldown-panel ul:first-of-type > li:first-child .spooldown-row-title").getText()) === "Sign the quote");
		await browser.pause(1500);
		mkdirSync("artifacts", { recursive: true });
		const version = await browser.executeObsidian(({ obsidian }) => obsidian.apiVersion);
		await browser.saveScreenshot(`artifacts/listing-${mobile ? "mobile" : "desktop"}-${version}.png`);
	});
});
