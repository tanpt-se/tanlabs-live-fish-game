export class SpatialHash {
	private readonly cellSize: number;
	private readonly buckets = new Map<string, string[]>();

	constructor(cellSize: number) {
		this.cellSize = cellSize;
	}

	clear(): void {
		this.buckets.clear();
	}

	insert(id: string, x: number, y: number): void {
		const key = this.key(x, y);
		const bucket = this.buckets.get(key);
		if (bucket) bucket.push(id);
		else this.buckets.set(key, [id]);
	}

	query(x: number, y: number, radius: number): string[] {
		const minCx = Math.floor((x - radius) / this.cellSize);
		const maxCx = Math.floor((x + radius) / this.cellSize);
		const minCy = Math.floor((y - radius) / this.cellSize);
		const maxCy = Math.floor((y + radius) / this.cellSize);
		const results: string[] = [];
		for (let cx = minCx; cx <= maxCx; cx++) {
			for (let cy = minCy; cy <= maxCy; cy++) {
				const bucket = this.buckets.get(`${cx}:${cy}`);
				if (bucket) results.push(...bucket);
			}
		}
		return results;
	}

	private key(x: number, y: number): string {
		return `${Math.floor(x / this.cellSize)}:${Math.floor(y / this.cellSize)}`;
	}
}
