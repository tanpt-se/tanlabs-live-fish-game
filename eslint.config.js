import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
	{
		ignores: [
			"**/dist/**",
			"**/worker-configuration.d.ts",
			"**/node_modules/**",
		],
	},
	{
		extends: [js.configs.recommended, ...tseslint.configs.recommended],
		files: ["**/*.{ts,tsx}"],
		languageOptions: {
			ecmaVersion: 2020,
			globals: globals.browser,
		},
		plugins: {
			"react-hooks": reactHooks,
			"react-refresh": reactRefresh,
		},
		rules: {
			...reactHooks.configs.recommended.rules,
			"react-refresh/only-export-components": [
				"warn",
				{ allowConstantExport: true },
			],
		},
	},
	{
		files: ["apps/game/src/main.tsx"],
		rules: {
			"react-refresh/only-export-components": "off",
		},
	},
	{
		files: ["packages/game-engine/**/*.{ts,tsx}"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					paths: [
						{
							name: "phaser",
							message: "game-engine must stay renderer-agnostic.",
						},
						{
							name: "react",
							message: "game-engine must stay UI-agnostic.",
						},
						{
							name: "react-dom",
							message: "game-engine must stay UI-agnostic.",
						},
						{
							name: "hono",
							message: "game-engine must stay transport-agnostic.",
						},
					],
				},
			],
		},
	},
	{
		files: ["apps/game/src/shared/**/*.{ts,tsx}"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["@/app/*", "@/scenes/*", "@/game/*"],
							message:
								"Shared modules cannot depend on app, scene, or game modules.",
						},
					],
				},
			],
		},
	},
	{
		files: ["apps/game/src/game/**/*.{ts,tsx}"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["@/app/*", "@/scenes/*"],
							message: "Game modules cannot depend on app or scene modules.",
						},
					],
				},
			],
		},
	},
	{
		files: ["apps/game/src/game/systems/session/**/*.{ts,tsx}"],
		rules: {
			"react-refresh/only-export-components": "off",
		},
	},
	{
		files: ["apps/game/src/scenes/**/*.{ts,tsx}"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["@/app/*"],
							message: "Scene modules cannot depend on app modules.",
						},
					],
				},
			],
		},
	},
);
