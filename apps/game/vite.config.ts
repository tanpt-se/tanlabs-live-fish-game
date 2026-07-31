import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

const packageMetadata = JSON.parse(
	readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

export default defineConfig({
	plugins: [react(), cloudflare()],
	define: {
		__APP_VERSION__: JSON.stringify(packageMetadata.version),
	},
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	build: {
		rollupOptions: {
			output: {
				manualChunks(id) {
					if (id.includes("/node_modules/@esotericsoftware/")) return "spine";
					if (id.includes("/node_modules/phaser/")) return "phaser";
				},
			},
		},
	},
	server: {
		host: "127.0.0.1",
		port: 5180,
		strictPort: true,
	},
	preview: {
		host: "127.0.0.1",
		port: 5180,
		strictPort: true,
	},
});
