/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
	readonly VITE_SPINE_FISH_BASE_URL?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
