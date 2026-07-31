import {
	createPhaserGame,
	destroyPhaserGame,
	getOceanScene,
} from "@/game/phaser/create-game";
import { useLiveSession } from "@/game/systems/session/live-session";
import { LiveFxOverlay } from "@/game/ui/LiveFxOverlay";
import { TopLeaderboard } from "@/game/ui/TopLeaderboard";
import { useShowToastSetting } from "@/game/ui/toast-setting";
import "@/scenes/game/styles/game-page.css";
import type { GameState } from "@tanlabs/types";
import type Phaser from "phaser";
import { useEffect, useRef } from "react";

interface GamePageProps {
	version: string;
}

/** Viewer surface — full-screen responsive tank. Ops live on /admin. */
export function GamePage({ version }: GamePageProps) {
	const hostRef = useRef<HTMLDivElement>(null);
	const gameRef = useRef<Phaser.Game | null>(null);
	const { state, connected, setFps, subscribeRenderState } = useLiveSession();
	const showToast = useShowToastSetting();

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
			<TopLeaderboard entries={state.leaderboard} />
			<div className="game-page__status">
				<span>v{version}</span>
				<span className={connected ? "is-online" : "is-offline"}>
					{connected ? "LIVE" : "RECONNECTING"}
				</span>
			</div>
		</div>
	);
}
