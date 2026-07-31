import "@/game/ui/styles/top-leaderboard.css";
import type { LeaderboardEntry } from "@tanlabs/types";
import {
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { topLeaderboardEntries } from "./leaderboard-model";
import {
	clampLeaderboardPosition,
	type LeaderboardPosition,
} from "./leaderboard-position";

interface TopLeaderboardProps {
	entries: readonly LeaderboardEntry[];
}

const POSITION_KEY = "tanlabs.top-leaderboard-position";

function savedPosition(): LeaderboardPosition {
	try {
		const value = JSON.parse(localStorage.getItem(POSITION_KEY) ?? "");
		if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) {
			return { x: value.x, y: value.y };
		}
	} catch {
		return { x: 0, y: 0 };
	}
	return { x: 0, y: 0 };
}

function clampToViewport(
	panel: HTMLElement,
	position: LeaderboardPosition,
	origin: LeaderboardPosition,
): LeaderboardPosition {
	return clampLeaderboardPosition(
		position,
		{ width: panel.offsetWidth, height: panel.offsetHeight },
		{ width: window.innerWidth, height: window.innerHeight },
		origin,
	);
}

export function TopLeaderboard({ entries }: TopLeaderboardProps) {
	const ranked = useMemo(() => topLeaderboardEntries(entries), [entries]);
	const panelRef = useRef<HTMLElement>(null);
	const rowsRef = useRef(new Map<string, HTMLLIElement>());
	const positionsRef = useRef(new Map<string, number>());
	const ranksRef = useRef(new Map<string, number>());
	const animationsRef = useRef(new Map<string, Animation>());
	const [position, setPosition] = useState(savedPosition);
	const [dragging, setDragging] = useState(false);
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		position: LeaderboardPosition;
		origin: LeaderboardPosition;
	} | null>(null);

	const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
		if (event.button !== 0) return;
		const panel = panelRef.current;
		if (!panel) return;
		const rect = panel.getBoundingClientRect();
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			position,
			origin: { x: rect.left - position.x, y: rect.top - position.y },
		};
		panel.setPointerCapture(event.pointerId);
		setDragging(true);
	};

	const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		const panel = panelRef.current;
		if (!drag || !panel || drag.pointerId !== event.pointerId) return;
		setPosition(
			clampToViewport(
				panel,
				{
					x: drag.position.x + event.clientX - drag.startX,
					y: drag.position.y + event.clientY - drag.startY,
				},
				drag.origin,
			),
		);
	};

	const stopDragging = (event: ReactPointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		const panel = panelRef.current;
		if (panel?.hasPointerCapture(event.pointerId)) {
			panel.releasePointerCapture(event.pointerId);
		}
		dragRef.current = null;
		setDragging(false);
	};

	useEffect(() => {
		try {
			localStorage.setItem(POSITION_KEY, JSON.stringify(position));
		} catch {
			return;
		}
	}, [position]);

	useLayoutEffect(() => {
		const handleResize = () => {
			const panel = panelRef.current;
			if (!panel) return;
			setPosition((current) => {
				const rect = panel.getBoundingClientRect();
				const origin = {
					x: rect.left - current.x,
					y: rect.top - current.y,
				};
				return clampToViewport(panel, current, origin);
			});
		};
		handleResize();
		window.addEventListener("resize", handleResize);
		return () => window.removeEventListener("resize", handleResize);
	}, []);

	useLayoutEffect(() => {
		const nextPositions = new Map<string, number>();
		const nextRanks = new Map<string, number>();
		const activeIds = new Set(ranked.map((item) => item.playerId));
		const reducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;

		for (const [playerId, animation] of animationsRef.current) {
			if (activeIds.has(playerId)) continue;
			animation.cancel();
			animationsRef.current.delete(playerId);
		}

		for (const item of ranked) {
			const row = rowsRef.current.get(item.playerId);
			if (!row) continue;
			const top = row.offsetTop;
			nextPositions.set(item.playerId, top);
			nextRanks.set(item.playerId, item.rank);
			const previousTop = positionsRef.current.get(item.playerId);
			const previousRank = ranksRef.current.get(item.playerId);
			const offset = previousTop == null ? 0 : previousTop - top;
			if (
				reducedMotion ||
				previousRank === item.rank ||
				Math.abs(offset) < 1 ||
				!row.animate
			) {
				continue;
			}
			animationsRef.current.get(item.playerId)?.cancel();
			const animation = row.animate(
				[
					{ transform: `translateY(${offset}px)`, zIndex: 4 },
					{ transform: "translateY(0)", zIndex: 4 },
				],
				{
					duration: 380,
					easing: "cubic-bezier(0.22, 0.78, 0.24, 1)",
				},
			);
			animationsRef.current.set(item.playerId, animation);
			animation.addEventListener(
				"finish",
				() => {
					if (animationsRef.current.get(item.playerId) === animation) {
						animationsRef.current.delete(item.playerId);
					}
				},
				{ once: true },
			);
		}

		positionsRef.current = nextPositions;
		ranksRef.current = nextRanks;
	}, [ranked]);

	useLayoutEffect(() => {
		const animations = animationsRef.current;
		return () => {
			for (const animation of animations.values()) {
				animation.cancel();
			}
			animations.clear();
		};
	}, []);

	return (
		<section
			ref={panelRef}
			className={`top-leaderboard${dragging ? " top-leaderboard--dragging" : ""}`}
			aria-label="Top 10 leaderboard, kéo để di chuyển"
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={stopDragging}
			onPointerCancel={stopDragging}
			style={{ transform: `translate3d(${position.x}px, ${position.y}px, 0)` }}
		>
			<ol className="top-leaderboard__list">
				{ranked.map((item) => (
					<li
						key={item.playerId}
						ref={(node) => {
							if (node) rowsRef.current.set(item.playerId, node);
							else rowsRef.current.delete(item.playerId);
						}}
						className={`top-leaderboard__row top-leaderboard__row--${Math.min(item.rank, 4)}`}
					>
						<span className="top-leaderboard__rank">{item.rank}</span>
						<strong className="top-leaderboard__exp">
							{item.exp.toLocaleString("vi-VN")}
						</strong>
						<span className="top-leaderboard__name">{item.username}</span>
					</li>
				))}
			</ol>
			{ranked.length === 0 ? (
				<div className="top-leaderboard__empty">Đang chờ người chơi…</div>
			) : null}
		</section>
	);
}
