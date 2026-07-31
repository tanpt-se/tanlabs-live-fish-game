import {
	createPhaserGame,
	destroyPhaserGame,
	getOceanScene,
} from "@/game/phaser/create-game";
import { useLiveSession } from "@/game/systems/session/live-session";
import { LiveFxOverlay } from "@/game/ui/LiveFxOverlay";
import { TopLeaderboard } from "@/game/ui/TopLeaderboard";
import "@/scenes/game/styles/game-page.css";
import type { GameState } from "@tanlabs/types";
import type Phaser from "phaser";
import { useEffect, useRef } from "react";

const DEFAULT_LAYOUT = { nx: 0, ny: 0, visible: true };

/** Viewer surface — full-screen responsive tank. Ops live on /admin. */
export function GamePage() {
	const hostRef = useRef<HTMLDivElement>(null);
	const gameRef = useRef<Phaser.Game | null>(null);
	const { state, setFps, setLeaderboardLayout, subscribeRenderState } =
		useLiveSession();
	const layout = state.uiLayout?.leaderboard ?? DEFAULT_LAYOUT;
	const showToast = state.uiLayout?.toastsVisible !== false;
	const showLeaderboard = layout.visible !== false;

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		const game = createPhaserGame(host, setFps);
		gameRef.current = game;

		const onState = (next: Readonly<GameState>) => {
			getOceanScene(game)?.syncState(next);
		};
		const unsub = subscribeRenderState(onState);

		const refit = () => {
			const scene = getOceanScene(game);
			game.scale.refresh();
			scene?.refitViewport();
		};

		const ro = new ResizeObserver(() => refit());
		ro.observe(host);

		const onOrientation = () => {
			window.setTimeout(refit, 120);
		};
		window.addEventListener("orientationchange", onOrientation);
		window.addEventListener("resize", refit);
		window.visualViewport?.addEventListener("resize", refit);

		return () => {
			unsub();
			ro.disconnect();
			window.removeEventListener("orientationchange", onOrientation);
			window.removeEventListener("resize", refit);
			window.visualViewport?.removeEventListener("resize", refit);
			destroyPhaserGame(game);
			gameRef.current = null;
			host.replaceChildren();
		};
	}, [setFps, subscribeRenderState]);

	return (
		<div className="game-page">
			<div ref={hostRef} className="game-page__canvas" />
			{showToast ? (
				<LiveFxOverlay latest={state.eventLog[0]} log={state.eventLog} />
			) : null}
			{showLeaderboard ? (
				<TopLeaderboard
					fishes={state.fishes}
					layout={{ nx: layout.nx, ny: layout.ny }}
					onLayoutChange={({ nx, ny }) => setLeaderboardLayout(nx, ny)}
				/>
			) : null}
		</div>
	);
}
