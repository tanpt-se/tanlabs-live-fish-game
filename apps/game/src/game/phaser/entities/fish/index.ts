export {
	FISH_ANIM,
	FISH_BUBBLE,
	FISH_NAME,
	type FishAnimConfig,
	type FishBubbleConfig,
	type FishNameConfig,
} from "./anim";
export { commentBubbleScale, syncFishCommentBubble } from "./bubble";
export {
	FISH_TEX_BASE,
	STAGE_COLORS,
	bakeFishTextures,
	drawFishSilhouette,
	fishArtTextureKey,
	fishDisplayTextureKey,
	fishTextureBaseRadius,
	fishTextureKey,
	preloadFishArt,
} from "./draw";
export {
	nameplateScale,
	nameplateScreenFontPx,
	nameplateWorldFontPx,
	syncFishNameplate,
} from "./nameplate";
export { FishImagePool } from "./pool";
export {
	FISH_SPINE_ENABLED,
	SpinePlugin,
	preloadFishSpineAssets,
} from "./spine";
export { syncFishes } from "./sync";
export {
	createFishVisual,
	destroyFishVisual,
	type BubbleHost,
	type FishVisual,
} from "./visual";
