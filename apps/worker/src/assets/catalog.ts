import type { AssetCatalog } from "@tanlabs/cloud";

const FALLBACK_ITEMS = [
	...Array.from({ length: 5 }, (_, stage) => ({
		id: `fish-stage-${stage}`,
		kind: "fish" as const,
		path: `spine/fish/stages/stage-${stage}.png`,
	})),
	...["crumb", "plankton", "krill", "steak"].map((kind) => ({
		id: `food-${kind}`,
		kind: "sprite" as const,
		path: `entities/food/${kind}.png`,
	})),
	{
		id: "food-shrimp",
		kind: "sprite" as const,
		path: "entities/food/shrimp-live-v2.png",
	},
	{
		id: "food-crab",
		kind: "sprite" as const,
		path: "entities/food/crab-body-v2.png",
	},
	{
		id: "food-squid",
		kind: "sprite" as const,
		path: "entities/food/squid-v2.png",
	},
	...["small", "medium", "large"].map((size) => ({
		id: `hook-${size}`,
		kind: "sprite" as const,
		path: `entities/hooks/${size}.png`,
	})),
	{
		id: "turtle-body",
		kind: "sprite" as const,
		path: "entities/turtle/sea-turtle-body-v3.png",
	},
	{
		id: "turtle-flipper",
		kind: "sprite" as const,
		path: "entities/turtle/sea-turtle-flipper-v2.png",
	},
	{
		id: "boss",
		kind: "sprite" as const,
		path: "entities/boss/abyssal-shark.png",
	},
	{ id: "map-ocean", kind: "map" as const, path: "ocean-bg-21x9.webp" },
];

export async function getAssetCatalog(
	bucket: R2Bucket,
	origin: string,
): Promise<AssetCatalog> {
	const objects: R2Object[] = [];
	let cursor: string | undefined;
	do {
		const listed = await bucket.list({ limit: 500, cursor });
		objects.push(...listed.objects);
		cursor = listed.truncated ? listed.cursor : undefined;
	} while (cursor && objects.length < 2000);

	const fromR2 = objects.map((obj) => {
		const kind = inferKind(obj.key);
		return {
			id: obj.key,
			kind,
			path: obj.key,
			url: `${origin}/api/assets/object/${encodeAssetKey(obj.key)}`,
		};
	});

	const items =
		fromR2.length > 0
			? fromR2
			: FALLBACK_ITEMS.map((item) => ({
					...item,
					url: `${origin}/assets/${item.path}`,
				}));

	return {
		baseUrl: `${origin}/api/assets/object`,
		items,
	};
}

function encodeAssetKey(key: string): string {
	return key.split("/").map(encodeURIComponent).join("/");
}

function inferKind(
	key: string,
): "fish" | "sprite" | "map" | "audio" | "particle" {
	if (key.startsWith("fish/")) return "fish";
	if (key.startsWith("map/")) return "map";
	if (key.startsWith("audio/")) return "audio";
	if (key.startsWith("particle/")) return "particle";
	return "sprite";
}
