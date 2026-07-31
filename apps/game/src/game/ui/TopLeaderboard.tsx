import "@/game/ui/styles/top-leaderboard.css";
import type { Fish, NormalizedPanelPosition } from "@tanlabs/types";
import {
	type PointerEvent as ReactPointerEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { formatBoardScore } from "./format-board-score";
import {
	fishesBoardSignature,
	type RankedLeaderboardEntry,
	topLeaderboardFromFishes,
} from "./leaderboard-model";
import {
	clampLeaderboardPosition,
	denormalizeLeaderboardPosition,
	type LeaderboardPosition,
	normalizeLeaderboardPosition,
} from "./leaderboard-position";

interface TopLeaderboardProps {
	fishes: Readonly<Record<string, Fish>>;
	layout: NormalizedPanelPosition;
	onLayoutChange: (layout: NormalizedPanelPosition) => void;
}

const DRAG_THRESHOLD_PX = 4;
const BOARD_NAME_MAX_CHARS = 20;

function truncateBoardName(name: string): string {
	const trimmed = name.trim();
	const chars = Array.from(trimmed);
	if (chars.length <= BOARD_NAME_MAX_CHARS) return trimmed;
	return `${chars.slice(0, BOARD_NAME_MAX_CHARS - 1).join("")}…`;
}

function containerSize(panel: HTMLElement): { width: number; height: number } {
	const parent = panel.offsetParent as HTMLElement | null;
	if (parent) {
		return { width: parent.clientWidth, height: parent.clientHeight };
	}
	return { width: window.innerWidth, height: window.innerHeight };
}

function panelSize(panel: HTMLElement) {
	return { width: panel.offsetWidth, height: panel.offsetHeight };
}

export function TopLeaderboard({
	fishes,
	layout,
	onLayoutChange,
}: TopLeaderboardProps) {
	// Score fingerprint: skip top-N rebuild when HUD tick only moved positions.
	const boardCacheRef = useRef<{
		sig: string;
		ranked: RankedLeaderboardEntry[];
	}>({ sig: "", ranked: [] });
	const boardSig = fishesBoardSignature(fishes);
	if (boardSig !== boardCacheRef.current.sig) {
		boardCacheRef.current = {
			sig: boardSig,
			ranked: topLeaderboardFromFishes(fishes),
		};
	}
	const ranked = boardCacheRef.current.ranked;
	const panelRef = useRef<HTMLElement>(null);
	const rowsRef = useRef(new Map<string, HTMLLIElement>());
	const expRefs = useRef(new Map<string, HTMLElement>());
	const positionsRef = useRef(new Map<string, number>());
	const ranksRef = useRef(new Map<string, number>());
	const expValuesRef = useRef(new Map<string, number>());
	const animationsRef = useRef(new Map<string, Animation>());
	const scoreAnimationsRef = useRef(new Map<string, Animation>());
	const draggingRef = useRef(false);
	const positionRef = useRef<LeaderboardPosition>({ left: 8, top: 8 });
	const [position, setPosition] = useState<LeaderboardPosition>({
		left: 8,
		top: 8,
	});
	const [dragging, setDragging] = useState(false);
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		origin: LeaderboardPosition;
		moved: boolean;
	} | null>(null);

	const commitPosition = (next: LeaderboardPosition) => {
		positionRef.current = next;
		setPosition(next);
	};

	const applyRemoteLayout = () => {
		const panel = panelRef.current;
		if (!panel || draggingRef.current) return;
		commitPosition(
			denormalizeLeaderboardPosition(
				layout,
				panelSize(panel),
				containerSize(panel),
			),
		);
	};

	const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
		if (event.button !== 0) return;
		const panel = panelRef.current;
		if (!panel) return;
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			origin: positionRef.current,
			moved: false,
		};
		panel.setPointerCapture(event.pointerId);
		draggingRef.current = true;
		setDragging(true);
	};

	const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
		const drag = dragRef.current;
		const panel = panelRef.current;
		if (!drag || !panel || drag.pointerId !== event.pointerId) return;
		const dx = event.clientX - drag.startX;
		const dy = event.clientY - drag.startY;
		if (
			!drag.moved &&
			dx * dx + dy * dy < DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX
		) {
			return;
		}
		drag.moved = true;
		commitPosition(
			clampLeaderboardPosition(
				{
					left: drag.origin.left + dx,
					top: drag.origin.top + dy,
				},
				panelSize(panel),
				containerSize(panel),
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
		draggingRef.current = false;
		setDragging(false);

		if (!panel || !drag.moved) return;
		const next = clampLeaderboardPosition(
			positionRef.current,
			panelSize(panel),
			containerSize(panel),
		);
		commitPosition(next);
		onLayoutChange(
			normalizeLeaderboardPosition(
				next,
				panelSize(panel),
				containerSize(panel),
			),
		);
	};

	useLayoutEffect(() => {
		applyRemoteLayout();
	}, [layout.nx, layout.ny]);

	useLayoutEffect(() => {
		const handleResize = () => applyRemoteLayout();
		handleResize();
		window.addEventListener("resize", handleResize);
		return () => window.removeEventListener("resize", handleResize);
	}, [layout.nx, layout.ny]);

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
		for (const [playerId, animation] of scoreAnimationsRef.current) {
			if (activeIds.has(playerId)) continue;
			animation.cancel();
			scoreAnimationsRef.current.delete(playerId);
		}

		for (const item of ranked) {
			const previousExp = expValuesRef.current.get(item.playerId);
			expValuesRef.current.set(item.playerId, item.exp);
			const scoreEl = expRefs.current.get(item.playerId);
			if (
				!reducedMotion &&
				scoreEl?.animate &&
				previousExp != null &&
				item.exp > previousExp
			) {
				scoreAnimationsRef.current.get(item.playerId)?.cancel();
				const scoreAnim = scoreEl.animate(
					[
						{ transform: "scale(1)" },
						{ transform: "scale(1.34)" },
						{ transform: "scale(1)" },
					],
					{
						duration: 320,
						easing: "cubic-bezier(0.22, 0.78, 0.24, 1)",
					},
				);
				scoreAnimationsRef.current.set(item.playerId, scoreAnim);
				scoreAnim.addEventListener(
					"finish",
					() => {
						if (scoreAnimationsRef.current.get(item.playerId) === scoreAnim) {
							scoreAnimationsRef.current.delete(item.playerId);
						}
					},
					{ once: true },
				);
			}

			const row = rowsRef.current.get(item.playerId);
			if (!row) continue;
			const top = row.offsetTop;
			nextPositions.set(item.playerId, top);
			nextRanks.set(item.playerId, item.rank);
			const previousTop = positionsRef.current.get(item.playerId);
			const offset = previousTop == null ? 0 : previousTop - top;
			if (reducedMotion || Math.abs(offset) < 1 || !row.animate) {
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

		for (const playerId of [...expValuesRef.current.keys()]) {
			if (!activeIds.has(playerId)) expValuesRef.current.delete(playerId);
		}

		positionsRef.current = nextPositions;
		ranksRef.current = nextRanks;
	}, [ranked]);

	useLayoutEffect(() => {
		const animations = animationsRef.current;
		const scoreAnimations = scoreAnimationsRef.current;
		return () => {
			for (const animation of animations.values()) {
				animation.cancel();
			}
			animations.clear();
			for (const animation of scoreAnimations.values()) {
				animation.cancel();
			}
			scoreAnimations.clear();
		};
	}, []);

	return (
		<section
			ref={panelRef}
			className={`top-leaderboard${dragging ? " top-leaderboard--dragging" : ""}`}
			aria-label="Top 5 leaderboard, kéo để di chuyển"
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={stopDragging}
			onPointerCancel={stopDragging}
			style={{ left: position.left, top: position.top }}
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
						<span className="top-leaderboard__name">
							{truncateBoardName(item.username)}
						</span>
						<strong
							ref={(node) => {
								if (node) expRefs.current.set(item.playerId, node);
								else expRefs.current.delete(item.playerId);
							}}
							className="top-leaderboard__exp"
						>
							{formatBoardScore(item.exp)}
						</strong>
					</li>
				))}
			</ol>
			{ranked.length === 0 ? (
				<div className="top-leaderboard__empty">Đang chờ người chơi…</div>
			) : null}
		</section>
	);
}
