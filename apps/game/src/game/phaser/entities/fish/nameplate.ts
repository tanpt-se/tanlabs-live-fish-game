import Phaser from "phaser";
import { FISH_NAME, type FishNameConfig } from "./anim";
import { snapWorldToCameraPixel } from "./pixel-snap";

export function nameplateScale(
	cameraZoom: number,
	viewW: number,
	viewH: number,
	cfg: FishNameConfig = FISH_NAME,
): number {
	const zoom = Math.max(0.05, cameraZoom);
	const viewMin = Math.min(viewW, viewH);
	const targetPx = Phaser.Math.Clamp(
		viewMin * cfg.viewFrac,
		cfg.targetPxMin,
		cfg.targetPxMax,
	);
	return Phaser.Math.Clamp(
		targetPx / (cfg.fontPx * zoom),
		cfg.scaleMin,
		cfg.scaleMax,
	);
}

function truncateName(name: string, maxChars: number): string {
	const trimmed = name.trim();
	const chars = Array.from(trimmed);
	if (chars.length <= maxChars) return trimmed;
	return `${chars.slice(0, Math.max(1, maxChars - 1)).join("")}…`;
}

export interface NameplateHost {
	nameplate: Phaser.GameObjects.Container | null;
	nameLabel: Phaser.GameObjects.Text | null;
	nameText: string;
	avatarInitial: Phaser.GameObjects.Text | null;
	lastNameScale: number;
	rx: number;
	ry: number;
	radius: number;
	bob: number;
}

function avatarColor(username: string): number {
	let hash = 2166136261;
	for (const char of username) {
		hash ^= char.codePointAt(0) ?? 0;
		hash = Math.imul(hash, 16777619);
	}
	const hue = Math.abs(hash) % 360;
	return Phaser.Display.Color.HSLToColor(hue / 360, 0.72, 0.52).color;
}

function avatarInitial(username: string): string {
	return Array.from(username.trim())[0]?.toLocaleUpperCase() ?? "?";
}

export function syncFishNameplate(
	scene: Phaser.Scene,
	visual: NameplateHost,
	username: string,
	level: number,
	scale: number,
	cfg: FishNameConfig = FISH_NAME,
): number {
	// LOD: skip tiny fish under contain-zoom.
	if (visual.radius < cfg.lodMinRadius) {
		if (visual.nameplate?.visible) visual.nameplate.setVisible(false);
		return 0;
	}

	const safeName = username.trim() || "?";
	const display = `[Lv.${Math.max(1, Math.floor(level))}] ${truncateName(
		safeName,
		cfg.maxChars,
	)}`;

	if (!visual.nameplate || !visual.nameLabel || !visual.avatarInitial) {
		const label = scene.add
			.text(0, 0, display, {
				fontFamily: cfg.fontFamily,
				fontSize: `${cfg.fontPx}px`,
				fontStyle: "700",
				color: cfg.color,
				align: "center",
				stroke: cfg.stroke,
				strokeThickness: cfg.strokeThickness,
			})
			.setOrigin(0.5, 1);
		label.setResolution(
			Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)),
		);
		label.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
		const avatarY = -label.height - cfg.avatarGap - cfg.avatarRadius;
		const avatar = scene.add
			.circle(0, avatarY, cfg.avatarRadius, avatarColor(safeName), 1)
			.setStrokeStyle(cfg.avatarStrokeThickness, cfg.avatarStroke, 0.95);
		const initial = scene.add
			.text(0, avatarY, avatarInitial(safeName), {
				fontFamily: cfg.fontFamily,
				fontSize: `${Math.round(cfg.avatarRadius * 1.15)}px`,
				fontStyle: "800",
				color: "#ffffff",
				stroke: cfg.stroke,
				strokeThickness: 2,
			})
			.setOrigin(0.5);
		initial.setResolution(
			Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)),
		);
		initial.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
		visual.nameplate = scene.add
			.container(0, 0, [avatar, initial, label])
			.setDepth(cfg.depth)
			.setScale(scale);
		visual.nameLabel = label;
		visual.avatarInitial = initial;
		visual.nameText = display;
		visual.lastNameScale = scale;
	} else if (visual.nameText !== display) {
		visual.nameLabel.setText(display);
		visual.avatarInitial.setText(avatarInitial(safeName));
		const avatar = visual.nameplate.list[0];
		if (avatar instanceof Phaser.GameObjects.Arc) {
			avatar.setFillStyle(avatarColor(safeName), 1);
		}
		visual.nameText = display;
	}

	if (Math.abs(visual.lastNameScale - scale) > cfg.scaleEpsilon) {
		visual.nameplate.setScale(scale);
		visual.lastNameScale = scale;
	}

	if (!visual.nameplate.visible) visual.nameplate.setVisible(true);
	const camera = scene.cameras.main;
	const y =
		visual.ry + visual.bob - visual.radius - cfg.offsetY * visual.lastNameScale;
	const x = snapWorldToCameraPixel(visual.rx, camera.worldView.x, camera.zoom);
	const snappedY = snapWorldToCameraPixel(y, camera.worldView.y, camera.zoom);
	if (visual.nameplate.x !== x || visual.nameplate.y !== snappedY) {
		visual.nameplate.setPosition(x, snappedY);
	}

	return (
		(visual.nameLabel.height + cfg.avatarGap + cfg.avatarRadius * 2 + 4) *
		visual.lastNameScale
	);
}
