import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const engineRoot = fileURLToPath(new URL("../", import.meta.url));

function collectTsFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = `${dir}${entry.name}`;
		if (entry.isDirectory()) {
			if (entry.name === "__tests__") return [];
			return collectTsFiles(`${path}/`);
		}
		return /\.tsx?$/.test(entry.name) ? [path] : [];
	});
}

describe("game-engine purity", () => {
	it("does not import phaser, react, or hono", () => {
		const files = collectTsFiles(engineRoot);
		const banned = /from\s+["'](phaser|react|react-dom|hono)["']/;
		const violations = files.flatMap((file) => {
			const source = readFileSync(file, "utf8");
			return banned.test(source) ? [file] : [];
		});
		expect(violations).toEqual([]);
	});
});
