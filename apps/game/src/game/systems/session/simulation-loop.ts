import type { GameEngine } from "@tanlabs/game-engine";

/** Drives fixed-timestep ticks from the browser clock (local fallback mode). */
export function startSimulationLoop(
	engine: GameEngine,
	tickHz: number,
): () => void {
	const stepMs = 1000 / tickHz;
	let raf = 0;
	let lastTs = 0;
	let accumulator = 0;
	let stopped = false;

	const frame = (ts: number) => {
		if (stopped) return;
		if (!lastTs) lastTs = ts;
		let frameDt = ts - lastTs;
		lastTs = ts;
		if (frameDt > 100) frameDt = 100;
		accumulator += frameDt;
		while (accumulator >= stepMs) {
			engine.dispatch({ type: "tick", dtMs: stepMs });
			accumulator -= stepMs;
		}
		raf = requestAnimationFrame(frame);
	};

	raf = requestAnimationFrame(frame);

	return () => {
		stopped = true;
		cancelAnimationFrame(raf);
	};
}
