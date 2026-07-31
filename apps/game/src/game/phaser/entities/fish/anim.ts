import { MOTION_DEFAULTS } from "../../motion";

/** Tunable swim / bob / wag / smoothing. Adjust here — not in the update loop. */
export const FISH_ANIM = {
	...MOTION_DEFAULTS,
	swimHzBase: 2.1,
	swimHzSpeed: 0.035,
	swimHzMax: 3.2,
	bobPhaseScale: 0.85,
	bobAmpBase: 1.2,
	bobAmpRadius: 0.045,
	wagRoll: 0.09,
	stretch: 0.045,
	squash: 0.035,
	minSpeedSqForTurn: 9,
	minSpeedSqForInitRot: 16,
	facingSwitchSpeedX: 40,
	facingSwitchVerticalRatio: 0.75,
	/** Override dwell when |vx| exceeds switch * this. */
	facingDwellForceMul: 2,
	facingDwellMs: 250,
	maxPitch: 0.38,
	/** Extra margin (× radius) around camera for swim culling. */
	cullMargin: 3,
	depth: 2,
} as const;

export const FISH_BUBBLE = {
	fontRem: 1.25,
	wrapWidthRem: 12,
	paddingXRem: 0.75,
	paddingYRem: 0.5,
	cornerRadiusRem: 0.625,
	scaleMin: 0.75,
	scaleMax: 3,
	fadeMs: 900,
	offsetYRem: 0.75,
} as const;

/** Always-on username label above the fish. */
export const FISH_NAME = {
	/** Reference size for stroke/avatar ratios (not the draw size). */
	fontPx: 12,
	viewFrac: 0.016,
	targetPxMin: 10,
	targetPxMax: 13,
	/** Clamp world-space font after screenPx / zoom. */
	worldFontMin: 6,
	worldFontMax: 36,
	offsetY: 4,
	maxChars: 14,
	depth: 24,
	color: "#ffffff",
	stroke: "#0a1a24",
	strokeThickness: 3,
	fontFamily: '"Segoe UI", "Trebuchet MS", sans-serif',
	fontStyle: "700",
	avatarRadius: 12,
	avatarGap: 3,
	avatarStroke: 0xffffff,
	avatarStrokeThickness: 2,
	/** Hide nameplate when presented radius is below this (LOD). */
	lodMinRadius: 6,
	/** Re-bake threshold for screen font px changes. */
	scaleEpsilon: 0.75,
} as const;

/** Bump when nameplate render path changes so live visuals recreate. */
export const FISH_NAME_STYLE_REV = 7;

export type FishAnimConfig = typeof FISH_ANIM;
export type FishBubbleConfig = typeof FISH_BUBBLE;
export type FishNameConfig = typeof FISH_NAME;
