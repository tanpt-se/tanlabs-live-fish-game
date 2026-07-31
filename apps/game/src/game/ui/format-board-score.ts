/**
 * Compact score for the live board.
 * K from 1_000, at most 1 decimal, truncated (1299 → "1,2 K").
 * Decimal separator is comma (vi style).
 *
 * Examples:
 *   999     → "999"
 *   1299    → "1,2 K"
 *   12166   → "12,1 K"
 *   121100  → "121,1 K"
 *   1123400 → "1,1234 M"
 */
export function formatBoardScore(value: number): string {
	const n = Number.isFinite(value) ? Math.max(0, value) : 0;
	return formatScaled(n);
}

function formatScaled(n: number): string {
	let scaled = n;
	let suffix = "";

	if (n >= 1_000_000_000) {
		scaled = n / 1_000_000_000;
		suffix = " B";
	} else if (n >= 1_000_000) {
		scaled = n / 1_000_000;
		suffix = " M";
	} else if (n >= 1_000) {
		scaled = n / 1_000;
		suffix = " K";
	}

	const intDigits = digitCount(Math.floor(scaled));
	const decimals =
		suffix === " K" ? 1 : Math.max(0, 5 - intDigits);
	const factor = 10 ** decimals;
	// Truncate K so 1299 → 1,2 K (not 1,3 K).
	let display =
		suffix === " K"
			? Math.floor(scaled * factor + Number.EPSILON) / factor
			: Math.round(scaled * factor) / factor;

	if (suffix === "" && display >= 1_000) {
		return formatScaled(display);
	}
	if (suffix === " K" && display >= 1_000) {
		return formatScaled(display * 1_000);
	}
	if (suffix === " M" && display >= 1_000) {
		return formatScaled(display * 1_000_000);
	}
	if (suffix === " B" && display >= 1_000) {
		display = 999.99;
	}

	return `${formatBody(display, decimals)}${suffix}`;
}

function digitCount(intPart: number): number {
	const n = Math.abs(Math.trunc(intPart));
	if (n === 0) return 1;
	return String(n).length;
}

function formatBody(value: number, decimals: number): string {
	const fixed = value.toFixed(decimals);
	const [intPart, frac = ""] = fixed.split(".");
	if (!decimals || !frac) return intPart ?? "0";
	const trimmed = frac.replace(/0+$/, "");
	if (!trimmed) return intPart ?? "0";
	return `${intPart},${trimmed}`;
}
