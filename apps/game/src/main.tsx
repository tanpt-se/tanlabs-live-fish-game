import { AppRoot } from "@/app/AppRoot";
import "@/index.css";
import { createRoot } from "react-dom/client";

// No React.StrictMode — it double-mounts Phaser + WebSocket in dev and
// stacks canvases / dual state streams (looks like 2–3 games flickering).
createRoot(document.getElementById("root")!).render(<AppRoot />);
