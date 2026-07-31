import { APP_VERSION } from "@/app/config/app";
import { LiveSessionProvider } from "@/game/systems/session/live-session";
import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

const AdminPage = lazy(() =>
	import("@/scenes/admin/AdminPage").then((module) => ({
		default: module.AdminPage,
	})),
);
const GamePage = lazy(() =>
	import("@/scenes/game/GamePage").then((module) => ({
		default: module.GamePage,
	})),
);

export function App() {
	return (
		<BrowserRouter>
			<LiveSessionProvider>
				<Suspense fallback={null}>
					<Routes>
						<Route path="/" element={<GamePage version={APP_VERSION} />} />
						<Route
							path="/admin"
							element={<AdminPage version={APP_VERSION} />}
						/>
					</Routes>
				</Suspense>
			</LiveSessionProvider>
		</BrowserRouter>
	);
}
