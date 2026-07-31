import { SpineGameObject, SpinePlugin } from "@esotericsoftware/spine-phaser";
import type { AiState, EvolutionStage } from "@tanlabs/types";
import type Phaser from "phaser";
import { FISH_ANIM } from "./anim";
import { fishSpineAnimationKind } from "./spine-state";

const baseUrl = import.meta.env.VITE_SPINE_FISH_BASE_URL?.trim().replace(
	/\/+$/u,
	"",
);

export const FISH_SPINE_DATA_KEY = "fish-spine-data";
export const FISH_SPINE_ATLAS_KEY = "fish-spine-atlas";
export const FISH_SPINE_ENABLED = Boolean(baseUrl);

const SKINS = ["stage-0", "stage-1", "stage-2", "stage-3", "stage-4"] as const;

const ANIMATION_CANDIDATES = {
	idle: ["idle", "swim"],
	swim: ["swim", "idle"],
	dash: ["dash", "swim", "idle"],
	eat: ["eat", "swim", "idle"],
} as const;

export interface SpineFish {
	object: SpineGameObject;
	baseRadius: number;
	animation: string;
}

export function preloadFishSpineAssets(scene: Phaser.Scene): void {
	if (!baseUrl) return;
	scene.load.spineJson(FISH_SPINE_DATA_KEY, `${baseUrl}/fish.json`);
	scene.load.spineAtlas(FISH_SPINE_ATLAS_KEY, `${baseUrl}/fish.atlas`, true);
}

function hasAssets(scene: Phaser.Scene): boolean {
	return (
		scene.cache.json.exists(FISH_SPINE_DATA_KEY) &&
		scene.cache.text.exists(FISH_SPINE_ATLAS_KEY)
	);
}

function availableAnimation(
	object: SpineGameObject,
	candidates: readonly string[],
): string | null {
	for (const name of candidates) {
		if (object.skeleton.data.findAnimation(name)) return name;
	}
	return object.skeleton.data.animations[0]?.name ?? null;
}

export function setSpineFishSkin(fish: SpineFish, stage: EvolutionStage): void {
	const skin = SKINS[stage];
	if (!fish.object.skeleton.data.findSkin(skin)) return;
	fish.object.skeleton.setSkinByName(skin);
	fish.object.skeleton.setSlotsToSetupPose();
}

export function setSpineFishAnimation(
	fish: SpineFish,
	aiState: AiState,
	speedSq: number,
): void {
	const kind = fishSpineAnimationKind(
		aiState,
		speedSq,
		FISH_ANIM.minSpeedSqForTurn,
	);
	const animation = availableAnimation(fish.object, ANIMATION_CANDIDATES[kind]);
	if (!animation || animation === fish.animation) return;
	fish.object.animationState.setAnimation(0, animation, true);
	fish.animation = animation;
}

export function createSpineFish(
	scene: Phaser.Scene,
	x: number,
	y: number,
	stage: EvolutionStage,
): SpineFish | null {
	if (!hasAssets(scene)) return null;
	try {
		const object = scene.add
			.spine(x, y, FISH_SPINE_DATA_KEY, FISH_SPINE_ATLAS_KEY)
			.setDepth(FISH_ANIM.depth);
		object.animationStateData.defaultMix = 0.16;
		object.updateSize();
		const bounds = object.boundsProvider.calculateBounds(object);
		const fish = {
			object,
			baseRadius: Math.max(1, bounds.height * 0.5),
			animation: "",
		};
		setSpineFishSkin(fish, stage);
		setSpineFishAnimation(fish, "Idle", 0);
		return fish;
	} catch {
		return null;
	}
}

export { SpinePlugin };
