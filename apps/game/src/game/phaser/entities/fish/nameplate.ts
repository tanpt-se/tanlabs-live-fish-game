import Phaser from "phaser";
import { FISH_NAME, FISH_NAME_STYLE_REV, type FishNameConfig } from "./anim";
import { snapWorldToCameraPixel } from "./pixel-snap";

/**
 * On-screen font size in CSS pixels (before camera zoom).
 * Baked textures are drawn at this size, then counter-scaled by 1/zoom
 * so the camera does not resample the glyphs while fish move.
 */
export function nameplateScreenFontPx(
	viewW: number,
	viewH: number,
	cfg: FishNameConfig = FISH_NAME,
): number {
	return Math.round(
		Phaser.Math.Clamp(
			Math.min(viewW, viewH) * cfg.viewFrac,
			cfg.targetPxMin,
			cfg.targetPxMax,
		),
	);
}

/** @deprecated Use nameplateScreenFontPx + zoom counter-scale. */
export function nameplateWorldFontPx(
	cameraZoom: number,
	viewW: number,
	viewH: number,
	cfg: FishNameConfig = FISH_NAME,
): number {
	const zoom = Math.max(0.05, cameraZoom);
	return nameplateScreenFontPx(viewW, viewH, cfg) / zoom;
}

/** @deprecated */
export function nameplateScale(
	cameraZoom: number,
	viewW: number,
	viewH: number,
	cfg: FishNameConfig = FISH_NAME,
): number {
	return nameplateWorldFontPx(cameraZoom, viewW, viewH, cfg);
}

function truncateName(name: string, maxChars: number): string {
	const trimmed = name.trim();
	const chars = Array.from(trimmed);
	if (chars.length <= maxChars) return trimmed;
	return `${chars.slice(0, Math.max(1, maxChars - 1)).join("")}…`;
}

export interface NameplateHost {
	/** Baked nameplate sprite (Image), not live Text. */
	nameplate: Phaser.GameObjects.Image | null;
	nameLabel: Phaser.GameObjects.Text | null;
	nameText: string;
	avatarInitial: Phaser.GameObjects.Text | null;
	nameTexKey: string;
	/** Last baked screen font px. */
	lastNameScale: number;
	nameStyleRev?: number;
	rx: number;
	ry: number;
	radius: number;
	bob: number;
}

function avatarColorCss(username: string): string {
	let hash = 2166136261;
	for (const char of username) {
		hash ^= char.codePointAt(0) ?? 0;
		hash = Math.imul(hash, 16777619);
	}
	const hue = Math.abs(hash) % 360;
	return `hsl(${hue} 78% 58%)`;
}

function avatarInitial(username: string): string {
	return Array.from(username.trim())[0]?.toLocaleUpperCase() ?? "?";
}

function releaseNameTexture(
	textures: Phaser.Textures.TextureManager,
	key: string,
): void {
	if (key && textures.exists(key)) textures.remove(key);
}

export function destroyFishNameplate(
	textures: Phaser.Textures.TextureManager,
	visual: NameplateHost,
): void {
	visual.nameplate?.destroy();
	visual.nameplate = null;
	releaseNameTexture(textures, visual.nameTexKey);
	visual.nameTexKey = "";
	visual.nameText = "";
	visual.lastNameScale = 0;
	visual.nameLabel = null;
	visual.avatarInitial = null;
}

function bakeNameplate(
	scene: Phaser.Scene,
	key: string,
	display: string,
	username: string,
	fontPx: number,
	cfg: FishNameConfig,
): { width: number; height: number } {
	releaseNameTexture(scene.textures, key);

	const avatarR = Math.max(
		3,
		Math.round((cfg.avatarRadius / cfg.fontPx) * fontPx),
	);
	const gap = Math.max(1, Math.round((cfg.avatarGap / cfg.fontPx) * fontPx));
	const stroke = Math.max(
		1,
		Math.round((cfg.strokeThickness / cfg.fontPx) * fontPx),
	);
	const font = `${cfg.fontStyle} ${fontPx}px ${cfg.fontFamily}`;

	const measure = document.createElement("canvas").getContext("2d");
	if (!measure) return { width: 1, height: 1 };
	measure.font = font;
	const textW = Math.ceil(measure.measureText(display).width);
	const textH = Math.ceil(fontPx * 1.3);
	const width = Math.max(textW + stroke * 2, avatarR * 2 + 2) + 2;
	const height = textH + gap + avatarR * 2 + stroke + 2;

	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, width);
	canvas.height = Math.max(1, height);
	const ctx = canvas.getContext("2d");
	if (!ctx) return { width: 1, height: 1 };

	ctx.imageSmoothingEnabled = false;
	const cx = width / 2;
	const avatarCy = avatarR + 1;
	const textBaselineY = height - 2;

	// Avatar disc
	ctx.beginPath();
	ctx.arc(cx, avatarCy, avatarR, 0, Math.PI * 2);
	ctx.fillStyle = avatarColorCss(username);
	ctx.fill();
	ctx.lineWidth = Math.max(
		1,
		(cfg.avatarStrokeThickness / cfg.fontPx) * fontPx,
	);
	ctx.strokeStyle = "#ffffff";
	ctx.stroke();

	// Avatar initial
	const initial = avatarInitial(username);
	const initialPx = Math.max(6, Math.round(avatarR * 1.1));
	ctx.font = `700 ${initialPx}px ${cfg.fontFamily}`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.lineWidth = Math.max(1, Math.round(initialPx * 0.18));
	ctx.strokeStyle = cfg.stroke;
	ctx.fillStyle = "#ffffff";
	ctx.strokeText(initial, cx, avatarCy);
	ctx.fillText(initial, cx, avatarCy);

	// Name label (bottom, origin-like)
	ctx.font = font;
	ctx.textAlign = "center";
	ctx.textBaseline = "bottom";
	ctx.lineJoin = "round";
	ctx.lineWidth = stroke;
	ctx.strokeStyle = cfg.stroke;
	ctx.fillStyle = cfg.color;
	ctx.strokeText(display, cx, textBaselineY);
	ctx.fillText(display, cx, textBaselineY);

	scene.textures.addCanvas(key, canvas);
	const texture = scene.textures.get(key);
	texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
	return { width: canvas.width, height: canvas.height };
}

export function syncFishNameplate(
	scene: Phaser.Scene,
	visual: NameplateHost,
	fishId: string,
	username: string,
	level: number,
	screenFontPx: number,
	cameraZoom: number,
	/** Precomputed 1/zoom from syncFishes — avoids per-fish divide. */
	invZoom?: number,
	/** When false, skip setScale (zoom unchanged this frame). */
	zoomChanged = true,
	cfg: FishNameConfig = FISH_NAME,
): number {
	const zoom = Math.max(0.05, cameraZoom);
	const scale = invZoom ?? 1 / zoom;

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
	const fontPx = Math.max(8, Math.round(screenFontPx));
	const texKey = `fish-name:${fishId}`;

	if (visual.nameStyleRev !== FISH_NAME_STYLE_REV) {
		destroyFishNameplate(scene.textures, visual);
	}

	const needsBake =
		!visual.nameplate ||
		visual.nameText !== display ||
		visual.lastNameScale !== fontPx ||
		visual.nameTexKey !== texKey;

	if (needsBake) {
		const prevKey = visual.nameTexKey;
		bakeNameplate(scene, texKey, display, safeName, fontPx, cfg);
		if (prevKey && prevKey !== texKey) {
			releaseNameTexture(scene.textures, prevKey);
		}

		if (!visual.nameplate) {
			visual.nameplate = scene.add
				.image(0, 0, texKey)
				.setOrigin(0.5, 1)
				.setDepth(cfg.depth);
		} else {
			visual.nameplate.setTexture(texKey);
		}
		visual.nameTexKey = texKey;
		visual.nameText = display;
		visual.lastNameScale = fontPx;
		visual.nameStyleRev = FISH_NAME_STYLE_REV;
	}

	const plate = visual.nameplate;
	if (!plate) return 0;

	// Counter-scale: bake is screen pixels → cancel camera zoom resampling.
	if (
		zoomChanged ||
		needsBake ||
		plate.scaleX !== scale ||
		plate.scaleY !== scale
	) {
		plate.setScale(scale);
	}
	plate.setAlpha(1);
	if (!plate.visible) plate.setVisible(true);

	const camera = scene.cameras.main;
	const lift = (cfg.offsetY / cfg.fontPx) * fontPx * scale;
	const worldX = visual.rx;
	const worldY = visual.ry - visual.radius - lift;
	const x = snapWorldToCameraPixel(worldX, camera.worldView.x, zoom);
	const y = snapWorldToCameraPixel(worldY, camera.worldView.y, zoom);
	if (plate.x !== x || plate.y !== y) plate.setPosition(x, y);

	// World-space height for comment bubble clearance.
	return plate.displayHeight + 4;
}
