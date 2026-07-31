import type { LiveEventEnvelope } from "@tanlabs/types";

class PermanentIngestError extends Error {}

export class IngestClient {
	private queue = Promise.resolve();

	constructor(
		private readonly url: string,
		private readonly token: string,
	) {}

	enqueue(envelope: LiveEventEnvelope): void {
		this.queue = this.queue
			.then(() => this.sendWithRetry(envelope))
			.catch((error: unknown) => {
				console.error("TikTok ingest failed", error);
			});
	}

	async flush(): Promise<void> {
		await this.queue;
	}

	private async sendWithRetry(envelope: LiveEventEnvelope): Promise<void> {
		let delayMs = 500;
		for (let attempt = 0; attempt < 5; attempt++) {
			try {
				const response = await fetch(this.url, {
					method: "POST",
					headers: {
						authorization: `Bearer ${this.token}`,
						"content-type": "application/json",
					},
					body: JSON.stringify(envelope),
					signal: AbortSignal.timeout(8_000),
				});
				if (response.ok) return;
				if (response.status >= 400 && response.status < 500) {
					throw new PermanentIngestError(
						`Ingest rejected event with ${response.status}`,
					);
				}
			} catch (error) {
				if (error instanceof PermanentIngestError || attempt === 4) throw error;
			}
			await new Promise((resolve) => setTimeout(resolve, delayMs));
			delayMs = Math.min(8_000, delayMs * 2);
		}
	}
}
