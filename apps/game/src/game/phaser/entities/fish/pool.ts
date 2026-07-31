import Phaser from "phaser";
import { FISH_ANIM } from "./anim";

const MAX_POOL = 32;

/**
 * Scene-owned image pool — avoids module-singleton leaks across HMR / game recreate.
 */
export class FishImagePool {
	private readonly pool: Phaser.GameObjects.Image[] = [];
	private readonly scene: Phaser.Scene;

	constructor(scene: Phaser.Scene) {
		this.scene = scene;
	}

	acquire(x: number, y: number, texKey: string): Phaser.GameObjects.Image {
		while (this.pool.length > 0) {
			const pooled = this.pool.pop()!;
			if (!pooled.scene || pooled.scene !== this.scene) {
				try {
					pooled.destroy();
				} catch {
					// ignore
				}
				continue;
			}
			pooled.setTexture(texKey);
			pooled.setPosition(x, y);
			pooled.setVisible(true);
			pooled.setActive(true);
			pooled.setDepth(FISH_ANIM.depth);
			pooled.setRotation(0);
			pooled.setFlipX(false);
			pooled.setFlipY(false);
			pooled.setAlpha(1);
			pooled.setScale(1);
			pooled.clearTint();
			return pooled;
		}
		return this.scene.add.image(x, y, texKey).setDepth(FISH_ANIM.depth);
	}

	release(image: Phaser.GameObjects.Image): void {
		if (!image.scene || image.scene !== this.scene) {
			try {
				image.destroy();
			} catch {
				// ignore
			}
			return;
		}
		image.setVisible(false);
		image.setActive(false);
		image.setAlpha(1);
		image.clearTint();
		if (this.pool.length >= MAX_POOL) {
			image.destroy();
			return;
		}
		this.pool.push(image);
	}

	clear(): void {
		for (const img of this.pool) {
			try {
				img.destroy();
			} catch {
				// ignore
			}
		}
		this.pool.length = 0;
	}
}
