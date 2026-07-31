import { useLiveSession } from "@/game/systems/session/live-session";
import "@/scenes/admin/styles/admin-page.css";
import type { AdminCommand } from "@tanlabs/types";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const EVENT_CONTROLS: {
	command: AdminCommand;
	label: string;
	payload?: unknown;
}[] = [
	{ command: "spawnTurtle", label: "Spawn Turtle" },
	{ command: "spawnFood", label: "Food ×8", payload: { count: 8 } },
	{ command: "foodRain", label: "Food Rain ×30" },
	{ command: "bloodMoon", label: "Blood Moon" },
];

interface AdminPageProps {
	version: string;
}

export function AdminPage({ version }: AdminPageProps) {
	const {
		state,
		fps,
		admin,
		dispatch,
		liveSocketRunning,
		setLiveSocketRunning,
		connected,
		mode,
		resetConnection,
		reconnecting,
		lastError,
		adminAuthenticated,
		loginAdmin,
		logoutAdmin,
		setUiVisibility,
	} = useLiveSession();
	const [username, setUsername] = useState("");
	const [commentText, setCommentText] = useState("Let's goooo!");
	const [loginUsername, setLoginUsername] = useState("");
	const [loginPassword, setLoginPassword] = useState("");
	const [loginPending, setLoginPending] = useState(false);
	const [playerFilter, setPlayerFilter] = useState("");
	const [wallNow, setWallNow] = useState(0);
	const showToast = state.uiLayout?.toastsVisible !== false;
	const showLeaderboard = state.uiLayout?.leaderboard?.visible !== false;
	const bloodMoon = state.bloodMoonUntilMs > state.timeMs;
	const players = Object.values(state.players).sort(
		(a, b) => b.exp - a.exp || b.kills - a.kills,
	);
	const normalizedPlayerFilter = playerFilter.trim().toLocaleLowerCase();
	const filteredPlayers = normalizedPlayerFilter
		? players.filter(
				(player) =>
					player.username
						.toLocaleLowerCase()
						.includes(normalizedPlayerFilter) ||
					player.id.toLocaleLowerCase().includes(normalizedPlayerFilter),
			)
		: players;

	useEffect(() => {
		const updateClock = () => setWallNow(Date.now());
		updateClock();
		const timer = window.setInterval(updateClock, 15_000);
		return () => window.clearInterval(timer);
	}, []);

	const sendMockComment = () => {
		const waiting = players.filter((p) => {
			const fish = p.fishId ? state.fishes[p.fishId] : undefined;
			return !fish;
		});
		const alive = players.filter((p) => {
			const fish = p.fishId ? state.fishes[p.fishId] : undefined;
			return Boolean(fish?.alive);
		});
		const pool =
			waiting.length > 0 ? waiting : alive.length > 0 ? alive : players;
		const target = pool[0];
		if (!target) return;
		dispatch({
			type: "comment",
			playerId: target.id,
			username: target.username,
			text: commentText.trim() || "Hello!",
		});
	};

	return (
		<div className="admin-page">
			<header className="admin-page__header">
				<div className="admin-page__brand">
					<span className="admin-page__eyebrow">Tanlabs Control Center</span>
					<div>
						<h1>Live Fish Admin</h1>
						<span className="admin-page__version">v{version}</span>
					</div>
				</div>
				<div className="admin-page__header-actions">
					<span
						className={`admin-page__connection ${
							connected ? "is-online" : "is-offline"
						}`}
					>
						<span />
						{connected ? "Live" : "Offline"}
					</span>
					<Link className="admin-page__game-link" to="/">
						Open game
					</Link>
				</div>
			</header>

			<main className="admin-page__content">
				{lastError ? (
					<div className="admin-page__alert" role="alert">
						<span>{lastError}</span>
						<button type="button" onClick={() => resetConnection()}>
							Retry connection
						</button>
					</div>
				) : null}

				<section className="admin-page__metrics" aria-label="Game overview">
					<div>
						<span>Players</span>
						<strong>{players.length}</strong>
					</div>
					<div>
						<span>Fish alive</span>
						<strong>{state.fishAlive}</strong>
					</div>
					<div>
						<span>Foods</span>
						<strong>{state.foodAlive}</strong>
					</div>
					<div>
						<span>FPS</span>
						<strong>{fps}</strong>
					</div>
					<div className="admin-page__metric-wide">
						<span>Current event</span>
						<strong>{state.currentEvent ?? "None"}</strong>
					</div>
					<div className="admin-page__metric-wide">
						<span>Boss</span>
						<strong>
							{state.boss?.alive
								? `${state.boss.name} · ${state.boss.hp}/${state.boss.maxHp}`
								: "None"}
						</strong>
					</div>
				</section>

				<div className="admin-page__dashboard">
					<div className="admin-page__stack">
						<section className="admin-page__panel">
							<div className="admin-page__panel-heading">
								<div>
									<span>Operations</span>
									<h2>Runtime controls</h2>
								</div>
								<span
									className={`admin-page__state-pill ${
										state.paused ? "is-paused" : "is-running"
									}`}
								>
									{state.paused ? "Paused" : "Running"}
								</span>
							</div>

							<div className="admin-page__status-row">
								<span>Socket: {connected ? mode : "offline"}</span>
								<span>
									Connector: {liveSocketRunning ? "simulated" : "off"}
								</span>
								{bloodMoon ? <span>Blood Moon active</span> : null}
							</div>

							<div className="admin-page__button-grid">
								<button
									type="button"
									className="admin-page__button--primary"
									disabled={!adminAuthenticated}
									onClick={() => admin(state.paused ? "resume" : "pause")}
								>
									{state.paused ? "Resume game" : "Pause game"}
								</button>
								<button
									type="button"
									disabled={!adminAuthenticated}
									onClick={() => setLiveSocketRunning(!liveSocketRunning)}
								>
									{liveSocketRunning ? "Stop connector" : "Start connector"}
								</button>
								<button
									type="button"
									disabled={reconnecting}
									onClick={() => resetConnection()}
								>
									{reconnecting ? "Reconnecting…" : "Reconnect socket"}
								</button>
								<button
									type="button"
									className="admin-page__button--danger"
									disabled={!adminAuthenticated}
									onClick={() => admin("reset")}
								>
									Reset game
								</button>
							</div>
						</section>

						<section className="admin-page__panel">
							<div className="admin-page__panel-heading">
								<div>
									<span>Gameplay</span>
									<h2>Events & tools</h2>
								</div>
							</div>
							<div className="admin-page__tool-sections">
								<div>
									<h3>Live events</h3>
									<div className="admin-page__buttons">
										{EVENT_CONTROLS.map((item) => (
											<button
												key={item.command}
												type="button"
												disabled={!adminAuthenticated}
												onClick={() => admin(item.command, item.payload)}
											>
												{item.label}
											</button>
										))}
									</div>
								</div>
								<div>
									<h3>Fishing</h3>
									<div className="admin-page__buttons">
										{(["small", "medium", "large"] as const).map(
											(size, index) => (
												<button
													key={size}
													type="button"
													disabled={!adminAuthenticated}
													onClick={() => admin("dropHook", { size })}
												>
													Hook {["S", "M", "L"][index]}
												</button>
											),
										)}
										<button
											type="button"
											disabled={!adminAuthenticated}
											onClick={() => admin("zoomFish")}
										>
											Zoom fish
										</button>
									</div>
								</div>
								<div>
									<h3>Display</h3>
									<div className="admin-page__buttons">
										<label className="admin-page__toggle">
											<input
												type="checkbox"
												checked={showToast}
												onChange={(event) =>
													setUiVisibility({
														toastsVisible: event.target.checked,
													})
												}
											/>
											<span>Show gameplay toast</span>
										</label>
										<label className="admin-page__toggle">
											<input
												type="checkbox"
												checked={showLeaderboard}
												onChange={(event) =>
													setUiVisibility({
														leaderboardVisible: event.target.checked,
													})
												}
											/>
											<span>Show leaderboard</span>
										</label>
									</div>
								</div>
							</div>
						</section>

						<section className="admin-page__panel">
							<div className="admin-page__panel-heading">
								<div>
									<span>Simulation</span>
									<h2>Audience interactions</h2>
								</div>
							</div>
							<div className="admin-page__form-grid">
								<form
									onSubmit={(event) => {
										event.preventDefault();
										if (!adminAuthenticated) return;
										sendMockComment();
									}}
								>
									<label htmlFor="admin-comment">Mock comment</label>
									<div className="admin-page__field-row">
										<input
											id="admin-comment"
											type="text"
											value={commentText}
											placeholder="Comment text"
											maxLength={72}
											onChange={(event) => setCommentText(event.target.value)}
										/>
										<button type="submit" disabled={!adminAuthenticated}>
											Send
										</button>
									</div>
									<p>Spawns or revives a fish and displays its chat bubble.</p>
								</form>
								<form
									onSubmit={(event) => {
										event.preventDefault();
										if (!adminAuthenticated) return;
										admin("addPlayer", {
											username: username.trim() || undefined,
										});
										setUsername("");
									}}
								>
									<label htmlFor="admin-player">Add player</label>
									<div className="admin-page__field-row">
										<input
											id="admin-player"
											type="text"
											value={username}
											placeholder="Username (optional)"
											maxLength={24}
											onChange={(event) => setUsername(event.target.value)}
										/>
										<button type="submit" disabled={!adminAuthenticated}>
											Add
										</button>
									</div>
									<div className="admin-page__quick-actions">
										<button
											type="button"
											disabled={!adminAuthenticated}
											onClick={() => admin("addPlayers", { count: 5 })}
										>
											+5 players
										</button>
										<button
											type="button"
											disabled={!adminAuthenticated}
											onClick={() => admin("addPlayers", { count: 10 })}
										>
											+10 players
										</button>
									</div>
								</form>
							</div>
						</section>
					</div>

					<aside className="admin-page__stack">
						<section className="admin-page__panel admin-page__panel--auth">
							<div className="admin-page__panel-heading">
								<div>
									<span>Security</span>
									<h2>Admin session</h2>
								</div>
								<span
									className={`admin-page__auth-dot ${
										adminAuthenticated ? "is-authenticated" : ""
									}`}
								/>
							</div>
							{adminAuthenticated ? (
								<div className="admin-page__signed-in">
									<div>
										<strong>Authenticated</strong>
										<span>Commands are unlocked</span>
									</div>
									<button type="button" onClick={() => void logoutAdmin()}>
										Sign out
									</button>
								</div>
							) : (
								<form
									className="admin-page__login"
									onSubmit={(event) => {
										event.preventDefault();
										if (loginPending) return;
										setLoginPending(true);
										void loginAdmin(loginUsername, loginPassword).then((ok) => {
											setLoginPending(false);
											if (ok) setLoginPassword("");
										});
									}}
								>
									<label htmlFor="admin-username">Username</label>
									<input
										id="admin-username"
										type="text"
										value={loginUsername}
										placeholder="Admin username"
										autoComplete="username"
										required
										onChange={(event) => setLoginUsername(event.target.value)}
									/>
									<label htmlFor="admin-password">Password</label>
									<input
										id="admin-password"
										type="password"
										value={loginPassword}
										placeholder="Admin password"
										autoComplete="current-password"
										required
										onChange={(event) => setLoginPassword(event.target.value)}
									/>
									<button type="submit" disabled={loginPending}>
										{loginPending ? "Signing in…" : "Sign in"}
									</button>
								</form>
							)}
						</section>

						<section className="admin-page__panel admin-page__log">
							<div className="admin-page__panel-heading">
								<div>
									<span>Realtime</span>
									<h2>Event log</h2>
								</div>
								<small>{state.eventLog.length}</small>
							</div>
							<ul>
								{state.eventLog.slice(0, 30).map((entry) => (
									<li key={entry.id}>
										<span className="admin-page__log-kind">{entry.kind}</span>
										<span>{entry.message}</span>
									</li>
								))}
								{state.eventLog.length === 0 ? (
									<li className="admin-page__empty">No events yet</li>
								) : null}
							</ul>
						</section>
					</aside>
				</div>

				<section className="admin-page__panel admin-page__players">
					<div className="admin-page__panel-heading">
						<div>
							<span>Roster</span>
							<h2>Player list</h2>
						</div>
						<div className="admin-page__player-tools">
							<input
								type="search"
								value={playerFilter}
								placeholder="Search player or ID"
								aria-label="Search players"
								onChange={(event) => setPlayerFilter(event.target.value)}
							/>
							<small>
								Showing {Math.min(filteredPlayers.length, 80)} /{" "}
								{players.length}
							</small>
						</div>
					</div>
					<div className="admin-page__table-wrap">
						<table>
							<thead>
								<tr>
									<th>Username</th>
									<th>Level</th>
									<th>Fish</th>
									<th>Kills</th>
									<th>Deaths</th>
									<th>EXP</th>
									<th>State</th>
									<th>Actions</th>
								</tr>
							</thead>
							<tbody>
								{filteredPlayers.slice(0, 80).map((player) => {
									const fish = player.fishId
										? state.fishes[player.fishId]
										: undefined;
									const bannedUntil = player.bannedUntilMs ?? 0;
									const banned = wallNow > 0 && bannedUntil > wallNow;
									const shielded =
										Boolean(fish?.alive) &&
										(fish?.shieldUntilMs ?? 0) > state.timeMs;
									const banMinutes = Math.max(
										1,
										Math.ceil((bannedUntil - wallNow) / 60_000),
									);
									return (
										<tr key={player.id}>
											<td>
												<strong>{player.username}</strong>
											</td>
											<td>{player.level}</td>
											<td>{fish?.id ?? "—"}</td>
											<td>{player.kills}</td>
											<td>{player.deaths}</td>
											<td>{player.exp}</td>
											<td>
												<span
													className={`admin-page__fish-state ${
														banned ? "is-banned" : fish?.alive ? "is-alive" : ""
													}`}
												>
													{banned
														? `Banned · ${banMinutes}m`
														: fish
															? fish.alive
																? fish.aiState
																: "Dead"
															: "In room"}
												</span>
											</td>
											<td>
												<div className="admin-page__player-actions">
													<button
														type="button"
														disabled={
															!adminAuthenticated ||
															banned ||
															Boolean(fish?.alive)
														}
														onClick={() =>
															admin("spawnPlayer", {
																playerId: player.id,
															})
														}
													>
														{fish?.alive ? "Alive" : "Spawn"}
													</button>
													<button
														type="button"
														disabled={
															!adminAuthenticated ||
															banned ||
															!fish?.alive ||
															shielded
														}
														onClick={() =>
															admin("buyShield", {
																playerId: player.id,
															})
														}
													>
														{shielded ? "Shielded" : "Gift shield 10s"}
													</button>
													<select
														value=""
														disabled={!adminAuthenticated}
														aria-label={`Ban ${player.username}`}
														onChange={(event) => {
															const durationMinutes = Number(
																event.target.value,
															);
															if (![3, 5, 15].includes(durationMinutes)) return;
															admin("banPlayer", {
																playerId: player.id,
																durationMinutes,
															});
														}}
													>
														<option value="">Ban…</option>
														<option value="3">3 minutes</option>
														<option value="5">5 minutes</option>
														<option value="15">15 minutes</option>
													</select>
												</div>
											</td>
										</tr>
									);
								})}
								{filteredPlayers.length === 0 ? (
									<tr>
										<td className="admin-page__empty" colSpan={8}>
											{players.length === 0
												? "No players in this room"
												: "No players match this search"}
										</td>
									</tr>
								) : null}
							</tbody>
						</table>
					</div>
				</section>
			</main>
		</div>
	);
}
