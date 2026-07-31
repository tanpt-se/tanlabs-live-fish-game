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
	facingSwitchSpeedX: 18,
	facingSwitchVerticalRatio: 0.45,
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
	fontPx: 14,
	viewFrac: 0.022,
	targetPxMin: 11,
	targetPxMax: 16,
	scaleMin: 1.15,
	scaleMax: 3.2,
	offsetY: 4,
	maxChars: 14,
	depth: 24,
	color: "#f4fbff",
	stroke: "#0a2433",
	strokeThickness: 4,
	fontFamily: '"Segoe UI", "Trebuchet MS", sans-serif',
	avatarRadius: 10,
	avatarGap: 3,
	avatarStroke: 0xffffff,
	avatarStrokeThickness: 2,
	/** Hide nameplate when presented radius is below this (LOD). */
	lodMinRadius: 7,
	/** Only call setScale when delta exceeds this. */
	scaleEpsilon: 0.03,
} as const;

export type FishAnimConfig = typeof FISH_ANIM;
export type FishBubbleConfig = typeof FISH_BUBBLE;
export type FishNameConfig = typeof FISH_NAME;
