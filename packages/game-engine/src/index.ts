export {
	DEFAULT_WORLD,
	EXP_PER_LEVEL,
	FISH_EDGE_INSET,
	FOOD_SHIELD_DURATION_MS,
	GIFT_SHIELD_DURATION_MS,
	RESPAWN_SHIELD_DURATION_MS,
	TURTLE_FIRST_SPAWN_DELAY_MS,
	TURTLE_SPAWN_INTERVAL_MAX_MS,
	TURTLE_SPAWN_INTERVAL_MIN_MS,
	evolutionFromLevel,
	levelFromExp,
	radiusFromLevel,
	radiusFromStage,
	speedFromLevel,
	speedFromRadius,
	speedFromStage,
} from "./constants";
export { createEngine } from "./engine";
export type { CreateEngineOptions, GameEngine } from "./engine";
export { SpatialHash } from "./spatial/spatial-hash";
export {
	FOOD_CATALOG,
	SHIELD_FOOD_DROP_RATE,
	SHIELD_FOOD_KIND,
	dampenFoodExp,
	foodMotionFromTemplate,
	foodTemplateFromLevel,
	pickFoodTemplate,
} from "./systems/food-catalog";
export type { FoodTemplate } from "./systems/food-catalog";
export {
	TURTLE_MAX_EATEN,
	TURTLE_MOUTH_OFFSET,
	TURTLE_MOUTH_RADIUS,
	TURTLE_SUCTION_HALF_WIDTH,
	TURTLE_SUCTION_LENGTH,
} from "./systems/turtle";
