/**
 * Gamefeel Benchmark v1.4 — pure data shapes, CSV parsing, and the name join.
 *
 * Source: https://github.com/kodasdream/gamefeel-benchmark
 *
 * The benchmark is game-development specific: 12 unpublished games, seven
 * sub-scores per model/effort row. It is deliberately kept OUT of
 * `ModelBenchmarks` — the overall score is an average of coding, gamefeel and
 * creativity sub-scores, so it answers a narrower question than the general
 * Coding index. It gets its own field and its own UI rows.
 *
 * The join is by NORMALIZED NAME, not a hand-written id map. Names drift
 * (`Deepseek V4.1-Flash-1017` vs `deepseek-v4.1-flash`), so the matcher accepts
 * an exact normalized name or a whitelisted variant suffix (`1017`,
 * `contributor`) and picks the longest match. That is what makes the dated
 * 1017 row win over the older `V4.1-Flash` row without hardcoding either id.
 */

import { modelIdentityKey } from '$lib/model-identity';

export interface GamefeelRow {
	/** Published model name, e.g. "Deepseek V4.1-Flash-1017". */
	model: string;
	/** Reasoning effort the row was run at, e.g. "Max". */
	effort: string;
	/** Lab that made the model, e.g. "DeepSeek". */
	lab: string;
	/** Published price per benchmark task, USD. Null when not known. */
	pricePerTaskUsd: number | null;
	/** Coding · create sub-score, 0-100. */
	create: number | null;
	/** Coding · bugfix / debugging sub-score, 0-100. */
	bugfix: number | null;
	/** Gamefeel sub-score, 0-100. */
	gamefeel: number | null;
	/** Creativity · ideas sub-score, 0-100. */
	ideas: number | null;
	/** Creativity · visuals sub-score, 0-100. */
	visuals: number | null;
	/** Creativity · audio sub-score, 0-100. */
	audio: number | null;
	/** Gamefeel reverse-evaluation sub-score, 0-100. */
	re: number | null;
	/** Average of the seven sub-scores, 0-100. */
	overall: number;
	openWeights: boolean | null;
}

/** A matched row, stamped with the date the CSV was fetched. */
export interface GamefeelScore extends GamefeelRow {
	/** ISO date (UTC) of the fetch, e.g. "2026-11-11". */
	capturedOn: string;
}

/** Lookup index built once per catalog refresh. */
export interface GamefeelIndex {
	byName: Map<string, GamefeelRow[]>;
	capturedOn: string;
}

/** The model fields the join may read. */
export interface GamefeelLookupModel {
	id: string;
	name: string;
	displayName?: string | null;
}

export const GAMEFEEL_META = {
	label: 'Gamefeel Benchmark v1.4',
	shortLabel: 'Gamefeel v1.4',
	description:
		'Game-development benchmark: 12 unpublished games, scored on coding create, coding bugfix, gamefeel and creativity.',
	url: 'https://kodasdream.github.io/gamefeel-benchmark/',
	dataUrl: 'https://github.com/kodasdream/gamefeel-benchmark/blob/main/data/gamefeelbench.csv'
} as const;

/**
 * Parse the published CSV.
 *
 * A hand-rolled parser rather than a dependency: the file is small, and the
 * only hard part is quoted fields (the last two rows carry a comma inside a
 * note). Rows without a model name or an overall score are partial records and
 * are dropped, matching the publisher's own "not in overall" rule.
 */
export function parseGamefeelCsv(text: string): GamefeelRow[] {
	const table = parseCsvRows(text);
	if (table.length < 2) return [];

	const header = table[0].map((h) => h.trim());
	const column = new Map(header.map((name, i) => [name, i]));
	const modelIndex = column.get('model');
	const effortIndex = column.get('effort');
	const labIndex = column.get('lab');
	const avgIndex = column.get('avg');
	if (modelIndex == null || effortIndex == null || labIndex == null || avgIndex == null) return [];

	const rows: GamefeelRow[] = [];
	for (const cells of table.slice(1)) {
		const model = cells[modelIndex]?.trim();
		const overall = numberAt(cells, avgIndex);
		if (!model || overall == null) continue;

		rows.push({
			model,
			effort: cells[effortIndex]?.trim() || 'Unknown',
			lab: cells[labIndex]?.trim() || 'Unknown',
			pricePerTaskUsd: numberAt(cells, column.get('price_per_task_usd')),
			create: numberAt(cells, column.get('create')),
			bugfix: numberAt(cells, column.get('bugfix')),
			gamefeel: numberAt(cells, column.get('gamefeel')),
			ideas: numberAt(cells, column.get('ideas')),
			visuals: numberAt(cells, column.get('visuals')),
			audio: numberAt(cells, column.get('audio')),
			re: numberAt(cells, column.get('re')),
			overall,
			openWeights: booleanAt(cells, column.get('open_weights'))
		});
	}
	return rows;
}

/** Build the normalized-name index once per refresh. */
export function buildGamefeelIndex(
	rows: GamefeelRow[],
	capturedAt: number = Date.now()
): GamefeelIndex {
	const byName = new Map<string, GamefeelRow[]>();
	for (const row of rows) {
		const key = normalizeGamefeelName(row.model);
		if (!key) continue;
		const bucket = byName.get(key);
		if (bucket) bucket.push(row);
		else byName.set(key, [row]);
	}
	return {
		byName,
		capturedOn: new Date(capturedAt).toISOString().slice(0, 10)
	};
}

/**
 * Match a catalog model to one Gamefeel row.
 *
 * The same model can appear at several effort levels, and a dated refresh can
 * appear beside its older name. Ranking: longest normalized published name
 * first (so `Deepseek V4.1-Flash-1017` beats `Deepseek V4.1-Flash`), then the
 * highest overall score. Prefix matches are accepted only for whitelisted
 * variant suffixes, so `qwen-3.8-flash` can never absorb
 * `Qwen-3.8-Flash-Next`.
 */
export function lookupGamefeel(
	index: GamefeelIndex,
	model: GamefeelLookupModel
): GamefeelScore | null {
	const names = [model.id, model.name, model.displayName ?? '']
		.map(normalizeGamefeelName)
		.filter((name) => name.length >= 6);

	const best = bestCandidate(collectCandidates(index, new Set(names)));
	return best ? { ...best, capturedOn: index.capturedOn } : null;
}

/** Every row a set of normalized names can resolve to, keyed by specificity. */
function collectCandidates(index: GamefeelIndex, names: Set<string>): Map<GamefeelRow, number> {
	const candidates = new Map<GamefeelRow, number>();

	for (const name of names) {
		const exact = index.byName.get(name);
		if (exact) {
			for (const row of exact) candidates.set(row, name.length);
			continue;
		}
		for (const [published, rows] of index.byName) {
			if (!isVariantOf(published, name)) continue;
			for (const row of rows) candidates.set(row, published.length);
		}
	}

	return candidates;
}

/** Longest published name wins; ties break on the higher overall score. */
function bestCandidate(candidates: Map<GamefeelRow, number>): GamefeelRow | null {
	let best: GamefeelRow | null = null;
	let bestLength = -1;
	for (const [row, length] of candidates) {
		if (length > bestLength || (length === bestLength && row.overall > (best?.overall ?? -1))) {
			best = row;
			bestLength = length;
		}
	}
	return best;
}

/** Lowercase, and drop everything that is not a letter or digit. */
export function normalizeGamefeelName(value: string): string {
	return modelIdentityKey(value);
}

/**
 * True when `published` is a specific variant of `candidate` (or the reverse
 * for the same base). Only suffixes the publisher uses for the SAME model are
 * allowed; `next`, `preview` and similar may denote a different checkpoint.
 */
function isVariantOf(published: string, candidate: string): boolean {
	if (!published.startsWith(candidate)) return false;
	const suffix = published.slice(candidate.length);
	return GAMEFEEL_VARIANT_SUFFIXES.has(suffix);
}

const GAMEFEEL_VARIANT_SUFFIXES = new Set(['1017', 'contributor']);

function numberAt(cells: string[], index: number | undefined): number | null {
	if (index == null) return null;
	const raw = cells[index]?.trim();
	if (!raw) return null;
	const value = Number(raw);
	return Number.isFinite(value) ? value : null;
}

function booleanAt(cells: string[], index: number | undefined): boolean | null {
	if (index == null) return null;
	const raw = cells[index]?.trim().toLowerCase();
	if (raw === 'yes') return true;
	if (raw === 'no') return false;
	return null;
}

/** RFC-4180-ish CSV reader: quoted fields, escaped quotes, CRLF. */
function parseCsvRows(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;

	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (quoted) {
			if (char !== '"') {
				field += char;
			} else if (text[i + 1] === '"') {
				field += '"';
				i++;
			} else {
				quoted = false;
			}
			continue;
		}
		if (char === '"') {
			quoted = true;
		} else if (char === ',') {
			row.push(field);
			field = '';
		} else if (char === '\n') {
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else if (char !== '\r') {
			field += char;
		}
	}

	if (field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}
