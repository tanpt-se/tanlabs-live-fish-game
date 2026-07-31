import { useSyncExternalStore } from "react";

const STORAGE_KEY = "tanlabs.showToast";
const CHANGE_EVENT = "tanlabs:show-toast-change";

export function parseShowToastSetting(value: string | null): boolean {
	return value !== "false";
}

function getSnapshot(): boolean {
	if (typeof window === "undefined") return true;
	return parseShowToastSetting(window.localStorage.getItem(STORAGE_KEY));
}

function subscribe(onChange: () => void): () => void {
	if (typeof window === "undefined") return () => undefined;
	const onStorage = (event: StorageEvent) => {
		if (event.key === STORAGE_KEY) onChange();
	};
	window.addEventListener("storage", onStorage);
	window.addEventListener(CHANGE_EVENT, onChange);
	return () => {
		window.removeEventListener("storage", onStorage);
		window.removeEventListener(CHANGE_EVENT, onChange);
	};
}

export function setShowToastSetting(enabled: boolean): void {
	window.localStorage.setItem(STORAGE_KEY, String(enabled));
	window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useShowToastSetting(): boolean {
	return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
