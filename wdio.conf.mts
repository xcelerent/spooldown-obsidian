import * as path from "node:path";

const vault = "e2e-tests/vault";
const obsidian = (extra: object) => ({ installerVersion: "latest", plugins: ["."], vault, ...extra });

export const config: WebdriverIO.Config = {
	runner: "local",
	framework: "mocha",
	specs: ["./e2e-tests/**/*.e2e.ts"],
	maxInstances: 1,
	capabilities: [
		{ browserName: "obsidian", browserVersion: "latest", "wdio:obsidianOptions": obsidian({}) },
		{ browserName: "obsidian", browserVersion: "earliest", "wdio:obsidianOptions": obsidian({}) },
		{
			browserName: "obsidian",
			browserVersion: "latest",
			"wdio:obsidianOptions": obsidian({ emulateMobile: true }),
			"goog:chromeOptions": { mobileEmulation: { deviceMetrics: { width: 450, height: 800, pixelRatio: 2 } } },
		},
	],
	services: ["obsidian"],
	reporters: ["obsidian"],
	cacheDir: path.resolve(".obsidian-cache"),
	mochaOpts: { ui: "bdd", timeout: 60000 },
	logLevel: "warn",
};
