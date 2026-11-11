/**
 * Gamefeel Benchmark — the server-only half.
 *
 * Only the network fetch lives here, so the CSV URL and the `fetch` call can
 * never enter a client bundle. Parsing, the types and the join are pure and
 * live in `$lib/gamefeel.ts`.
 *
 * The source is a static CSV in a public GitHub repo. A failed fetch must never
 * break the catalog: `refreshCache` catches it and the Gamefeel field stays
 * null, which the UI already renders as an em dash.
 */

import { parseGamefeelCsv, type GamefeelRow } from '$lib/gamefeel';

export const GAMEFEEL_CSV_URL =
	'https://raw.githubusercontent.com/kodasdream/gamefeel-benchmark/main/data/gamefeelbench.csv';

export async function fetchGamefeelRows(): Promise<GamefeelRow[]> {
	const res = await fetch(GAMEFEEL_CSV_URL, {
		headers: { accept: 'text/csv' },
		signal: AbortSignal.timeout(20_000)
	});
	if (!res.ok) throw new Error(`gamefeel csv: ${res.status}`);

	const rows = parseGamefeelCsv(await res.text());
	if (rows.length === 0) throw new Error('gamefeel csv: no scored rows');
	return rows;
}
