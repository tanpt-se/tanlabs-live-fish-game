import "@/game/ui/styles/live-fx.css";
import type { GameLogEntry, LiveFxKind } from "@tanlabs/types";
import { useEffect, useRef, useState } from "react";

interface FxItem {
	id: string;
	kind: string;
	label: string;
}

/** Only spotlight moments — not every kill/level/comment. */
const FX_KINDS = new Set<string>([
	"rose",
	"heart",
	"gift",
	"foodRain",
	"boss",
	"evolution",
	"bloodMoon",
	"follow",
	"share",
	"turtle",
	"hook",
	"catch",
]);

const MAX_VISIBLE = 3;
const MIN_GAP_MS = 700;
const SHOW_MS = 2600;

interface LiveFxOverlayProps {
	/** Newest-first event log slice from game state. */
	latest: GameLogEntry | undefined;
	log?: readonly GameLogEntry[];
}

export function LiveFxOverlay({ latest, log }: LiveFxOverlayProps) {
	const [items, setItems] = useState<FxItem[]>([]);
	const seenRef = useRef(new Set<string>());
	const queueRef = useRef<FxItem[]>([]);
	const lastShownAtRef = useRef(0);
	const drainTimerRef = useRef<number | null>(null);

	const enqueue = (entry: GameLogEntry) => {
		if (seenRef.current.has(entry.id)) return;
		if (!FX_KINDS.has(entry.kind)) return;
		seenRef.current.add(entry.id);
		if (seenRef.current.size > 200) {
			seenRef.current = new Set([...seenRef.current].slice(-100));
		}
		queueRef.current.push({
			id: entry.id,
			kind: entry.kind,
			label: formatFx(entry),
		});
		// Drop backlog so spam never piles up.
		if (queueRef.current.length > 4) {
			queueRef.current = queueRef.current.slice(-4);
		}
		scheduleDrain();
	};

	const scheduleDrain = () => {
		if (drainTimerRef.current != null) return;
		const wait = Math.max(
			0,
			MIN_GAP_MS - (Date.now() - lastShownAtRef.current),
		);
		drainTimerRef.current = window.setTimeout(() => {
			drainTimerRef.current = null;
			const next = queueRef.current.shift();
			if (!next) return;
			lastShownAtRef.current = Date.now();
			setItems((prev) => [...prev.slice(-(MAX_VISIBLE - 1)), next]);
			window.setTimeout(() => {
				setItems((prev) => prev.filter((x) => x.id !== next.id));
			}, SHOW_MS);
			if (queueRef.current.length > 0) scheduleDrain();
		}, wait);
	};

	useEffect(() => {
		if (log) {
			// Walk a few newest entries (log is newest-first).
			for (const entry of log.slice(0, 8)) enqueue(entry);
			return;
		}
		if (latest) enqueue(latest);
		// eslint-disable-next-line react-hooks/exhaustive-deps -- enqueue is stable enough per mount
	}, [latest, log]);

	useEffect(() => {
		return () => {
			if (drainTimerRef.current != null) {
				window.clearTimeout(drainTimerRef.current);
			}
		};
	}, []);

	return (
		<div className="live-fx" aria-hidden>
			{items.map((item) => (
				<div
					key={item.id}
					className={`live-fx__item live-fx__item--${item.kind}`}
				>
					{item.label}
				</div>
			))}
		</div>
	);
}

function formatFx(entry: GameLogEntry): string {
	const map: Partial<Record<LiveFxKind | string, string>> = {
		rose: "Rose",
		heart: "Heart",
		gift: "Gift",
		foodRain: "Food Rain",
		boss: "Boss",
		evolution: "Evolution",
		bloodMoon: "Blood Moon",
		follow: "Follow",
		share: "Share",
		turtle: "Turtle",
		hook: "Hook",
		catch: "Catch",
	};
	const tag = map[entry.kind] ?? entry.kind;
	return `${tag} — ${entry.message}`;
}
