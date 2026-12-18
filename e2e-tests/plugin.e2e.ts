import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { $, $$, browser, expect } from "@wdio/globals";

const texts = async (selector: string) => $$(selector).map((element) => element.getText());

/** Every file of the test vault, as Obsidian has it now. */
async function vaultNow(): Promise<Record<string, string>> {
	return browser.executeObsidian(async ({ app }) => {
		const files: Record<string, string> = {};
		for (const file of app.vault.getMarkdownFiles()) files[file.path] = await app.vault.read(file);
		return files;
	});
}

async function reloadPluginOn(ios: boolean): Promise<void> {
	await browser.executeObsidian(
		async ({ app, obsidian }, isIos) => {
			(obsidian.Platform as { isIosApp: boolean }).isIosApp = isIos;
			const opened: string[] = [];
			(window as unknown as { openedLinks: string[] }).openedLinks = opened;
			window.open = ((link: string) => {
				opened.push(link);
				return null;
			}) as typeof window.open;
			const { plugins } = app as unknown as { plugins: Record<"disablePlugin" | "enablePlugin", (id: string) => Promise<void>> };
			await plugins.disablePlugin("spooldown");
			await plugins.enablePlugin("spooldown");
		},
		ios,
	);
}

const openedLinks = () => browser.execute(() => (window as unknown as { openedLinks: string[] }).openedLinks);
const commands = () =>
	browser.executeObsidian(({ app }) =>
		Object.keys((app as unknown as { commands: { commands: object } }).commands.commands).filter((id) => id.startsWith("spooldown:")).sort(),
	);
const openFile = (path: string) =>
	browser.executeObsidian(async ({ app, obsidian }, target) => {
		const file = app.vault.getAbstractFileByPath(target);
		if (!(file instanceof obsidian.TFile)) throw new Error(`no file ${target}`);
		await app.workspace.getLeaf(false).openFile(file, { state: { mode: "source" } });
	}, path);

describe("Spooldown plugin", () => {
	let original: Record<string, string>;
	let name = "";

	before(async () => {
		original = await vaultNow();
		const { mobile, version } = await browser.executeObsidian(({ obsidian }) => ({ mobile: obsidian.Platform.isMobile, version: obsidian.apiVersion }));
		name = `${mobile ? "mobile" : "desktop"}-${version}`;
		mkdirSync("artifacts", { recursive: true });
	});

	afterEach(async function () {
		if (this.currentTest?.state === "failed") await browser.saveScreenshot(`artifacts/${name}-failed-${this.currentTest.title.slice(0, 20)}.png`);
	});

	it("starts with the test vault as it is on disk", () => {
		const onDisk = readdirSync("e2e-tests/vault", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".md"));
		expect(Object.keys(original)).toHaveLength(onDisk.length);
		for (const file of onDisk) expect(original[file.replaceAll("\\", "/")]).toBe(readFileSync(join("e2e-tests/vault", file), "utf8"));
	});

	it("offers no app links where there is no app", async () => {
		expect(await commands()).toEqual(["spooldown:open-panel"]);
	});

	it("lists to-dos, topics and notes, without copies, samples and other files", async () => {
		await browser.executeObsidianCommand("spooldown:open-panel");
		await expect($(".spooldown-panel ul:first-of-type > li:first-child > button")).toBeDisplayed();
		await browser.pause(800); // the sidebar slides in
		// Text counts only once it is visible, and the first time Obsidian opens the sidebar that can take a while.
		let lists: string[][] = [];
		const read = async () => {
			lists = await $$(".spooldown-panel .spooldown-list").map((list) => list.$$(".spooldown-row-title").map((row) => row.getText()));
			return lists.flat().every((title) => title !== "");
		};
		await browser.waitUntil(read, { timeout: 15000 }).catch(() => undefined);
		expect(lists).toEqual([
			["Sign the quote", "Zug buchen", "Choose the tiles", "Ask about the skip"],
			["Kitchen renovation"],
			["Reise planen", "Kitchen quote", "From Mem"],
		]);
		expect((await texts(".spooldown-panel .is-overdue .spooldown-row-details"))[0]).toBe("Overdue 2026-01-05 · Sam · Kitchen quote");
		expect(await $(".spooldown-record").isExisting()).toBe(false);
		await browser.saveScreenshot(`artifacts/${name}-panel.png`);
	});

	it("opens the note at the to-do", async () => {
		await $(".spooldown-panel ul:first-of-type > li:first-child > button").click();
		await browser.waitUntil(() => browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.basename === "2026-12-17 0915 Kitchen quote"));
	});

	it("follows a change made by the app, and the app's rewrite doesn't count as an edit", async () => {
		const path = "Spooldown/notes/2026/12/2026-12-17 0915 Kitchen quote.md";
		await openFile(path);
		const write = (from: string, to: string) =>
			browser.executeObsidian(async ({ app }, target, a, b) => {
				await app.vault.adapter.write(target, (await app.vault.adapter.read(target)).replace(a, b));
			}, path, from, to);
		await write("- [ ] Ask about the skip", "- [x] Ask about the skip");
		await browser.executeObsidianCommand("spooldown:open-panel");
		await browser.waitUntil(async () => (await $(".spooldown-panel h4:first-of-type .spooldown-count").getText()) === "3");
		expect(await texts(".notice")).toEqual([]);
		await write("- [x] Ask about the skip", "- [ ] Ask about the skip");
		await browser.waitUntil(async () => (await $(".spooldown-panel h4:first-of-type .spooldown-count").getText()) === "4");
	});

	it("changed no file", async () => {
		expect(await vaultNow()).toEqual(original);
	});

	it("opens the right app links on iPhone and iPad", async () => {
		await reloadPluginOn(true);
		expect(await commands()).toEqual(["spooldown:open-in-app", "spooldown:open-panel", "spooldown:record"]);
		await browser.executeObsidianCommand("spooldown:record");
		await openFile("Spooldown/topics/Kitchen renovation.md");
		await browser.executeObsidianCommand("spooldown:open-in-app");
		await openFile("Spooldown/notes/2026/12/2026-12-18 1830 Reise planen.md");
		await browser.executeObsidianCommand("spooldown:open-in-app");
		expect(await openedLinks()).toEqual([
			"spooldown://record",
			"spooldown://topic/5da02f77-b132-4e6e-9f9a-8c4b5a6f7e8d",
			"spooldown://note/2a7d9c44-8e0f-4b3b-8c67-5f1e2d3c4b5a",
		]);
		await browser.executeObsidianCommand("spooldown:open-panel");
		await expect($(".spooldown-record")).toBeDisplayed();
		await browser.pause(800);
		await browser.saveScreenshot(`artifacts/${name}-ios-panel.png`);
		await openFile("Shopping.md");
		const offered = await browser.executeObsidian(({ app }) =>
			(app as unknown as { commands: { commands: Record<string, { checkCallback(checking: boolean): boolean }> } }).commands.commands["spooldown:open-in-app"]?.checkCallback(true),
		);
		expect(offered).toBe(false);
		await reloadPluginOn(false);
	});

	it("warns once when a Spooldown file is typed in, and not for other files", async () => {
		const type = async (path: string) => {
			await openFile(path);
			await browser.executeObsidian(({ app }) => app.workspace.activeEditor?.editor?.focus());
			await browser.keys("x");
		};
		await type("Shopping.md");
		await browser.pause(300);
		expect(await texts(".notice")).toEqual([]);
		await type("Spooldown/topics/Kitchen renovation.md");
		await browser.waitUntil(async () => (await texts(".notice"))[0]?.includes("don't go back to Spooldown"));
		await browser.keys("y");
		await browser.pause(300);
		expect(await texts(".notice")).toHaveLength(1);
	});

	it("keeps the warning off when it is turned off in the settings", async () => {
		const settingsTab = (open: boolean) =>
			browser.executeObsidian(({ app }, show) => {
				const { setting } = app as unknown as { setting: { open(): void; openTabById(id: string): void; close(): void } };
				if (!show) return setting.close();
				setting.open();
				setting.openTabById("spooldown");
			}, open);
		const saved = () =>
			browser.executeObsidian(async ({ app }) => {
				const { plugins } = (app as unknown as { plugins: { plugins: Record<string, { loadData(): Promise<{ warnOnEdit?: boolean } | null> }> } }).plugins;
				return (await plugins["spooldown"]?.loadData())?.warnOnEdit;
			});
		await $(".notice").click(); // the reminder from the test above can cover the toggle
		await browser.waitUntil(async () => (await texts(".notice")).length === 0);
		await settingsTab(true);
		const toggle = $(".vertical-tab-content .checkbox-container");
		await expect(toggle).toBeDisplayed();
		await browser.pause(800); // on a phone the settings slide in
		expect(await toggle.getAttribute("class")).toContain("is-enabled");
		await toggle.click();
		await browser.waitUntil(async () => (await saved()) === false);
		await settingsTab(false);

		await reloadPluginOn(false); // forgets which files it has warned about
		await openFile("Spooldown/topics/Kitchen renovation.md");
		await browser.executeObsidian(({ app }) => app.workspace.activeEditor?.editor?.focus());
		await browser.keys("z");
		await browser.pause(300);
		expect(await texts(".notice")).toEqual([]);
	});
});
