/**
 * LLM Stats benchmark rows — the robust coding benchmark, separate from the
 * coarse `top_scores.code` category score.
 *
 * The `/stats/v1/models` list endpoint carries only `top_scores`, which is a
 * rounded category estimate (DeepSeek 50, Muse 70). The leaderboard endpoint
 * carries the individual dataset rows (DeepSWE 1.1, Terminal-Bench, SWE-bench
 * Pro, ...). This module matches a Go model to its leaderboard entry and picks
 * the ONE coding benchmark used by the Coding line.
 *
 * WHY DeepSWE 1.1 IS THE PRIMARY
 * ------------------------------
 * It is the most widely reported coding benchmark in the live Go universe (17
 * of the 25 models that match a leaderboard row), and it is a real agentic
 * coding eval rather than a rounded composite. Picking the widest-coverage
 * benchmark keeps the Coding column comparable across more models than any
 * other single choice.
 *
 * Do NOT fall through to a different coding benchmark here. A fallback would
 * silently compare DeepSWE against Terminal-Bench or SWE-bench Pro. Models
 * without DeepSWE 1.1 keep the existing blend fallbacks in `blend.ts`, which
 * already label their source.
 */

import { MIN_COVERAGE } from '$lib/canonical-benchmarks';
import { modelIdentityKey } from '$lib/model-identity';

export interface LlmStatsBenchmark {
	dataset_name: string;
	score: number;
	is_self_reported?: boolean | null;
	evaluated_by?: string | null;
	source_link?: string | null;
	analysis_method?: string | null;
	date_recorded?: string | null;
}

/** The leaderboard row shape this module needs. */
export interface LlmStatsBenchmarkModel {
	model_id: string;
	name: string;
	benchmarks: LlmStatsBenchmark[];
}

/** The selected coding benchmark, ready to write into `ModelBenchmarks`. */
export interface CodingBenchmark {
	id: string;
	label: string;
	/** 0-100, so it lands on the same display scale as the other benchmark fields. */
	score: number;
}

export const PRIMARY_CODING_BENCHMARK = 'deepswe-1.1';
export const PRIMARY_CODING_BENCHMARK_LABEL = 'DeepSWE 1.1';

/** Fields the matcher may read from a Go model. */
export interface LlmStatsBenchmarkLookup {
	id: string;
	name: string;
	displayName?: string | null;
	llmStatsId?: string | null;
	canonicalId?: string | null;
}

/**
 * Match a Go model to its leaderboard row.
 *
 * Names drift between the catalog and the leaderboard (`deepseek-v4.1-flash`
 * vs `deepseek-v4.1-flash-1017`, `muse-spark-1.2-contributor` vs
 * `muse-spark-1.2`), so the matcher accepts a whitelisted variant suffix in
 * EITHER direction: a 4-digit date refresh (`1017`, `0813`) or the
 * `contributor` tier. It deliberately refuses `preview`, `next` and other
 * words that can denote a different checkpoint.
 */
interface BenchmarkMatch {
	model: LlmStatsBenchmarkModel;
	exact: boolean;
	specificity: number;
}

export function matchLlmStatsBenchmarkModel(
	lookup: LlmStatsBenchmarkLookup,
	models: LlmStatsBenchmarkModel[]
): LlmStatsBenchmarkModel | null {
	const candidates = new Set(
		[
			lookup.id,
			lookup.name,
			lookup.displayName ?? '',
			lookup.llmStatsId ?? '',
			canonicalSuffix(lookup.canonicalId)
		]
			.map(normalizeLlmStatsName)
			.filter((name) => name.length >= 6)
	);

	const best = collectMatches(models, candidates).reduce<BenchmarkMatch | null>(
		(current, next) => (isBetterMatch(next, current) ? next : current),
		null
	);
	return best?.model ?? null;
}

/** Every published name that matches a candidate, with its exactness score. */
function collectMatches(
	models: LlmStatsBenchmarkModel[],
	candidates: Set<string>
): BenchmarkMatch[] {
	const matches: BenchmarkMatch[] = [];
	for (const model of models) {
		for (const published of [model.model_id, model.name]) {
			const key = normalizeLlmStatsName(published);
			if (!key) continue;
			for (const candidate of candidates) {
				const score = matchScore(key, candidate);
				if (score) matches.push({ model, ...score });
			}
		}
	}
	return matches;
}

/** Exact name wins; a whitelisted variant is accepted but ranked below exact. */
function matchScore(
	key: string,
	candidate: string
): { exact: boolean; specificity: number } | null {
	if (key === candidate) return { exact: true, specificity: key.length };
	if (!isVariant(key, candidate)) return null;
	return { exact: false, specificity: Math.max(key.length, candidate.length) };
}

function isBetterMatch(next: BenchmarkMatch, best: BenchmarkMatch | null): boolean {
	if (!best) return true;
	if (next.exact !== best.exact) return next.exact;
	if (next.specificity !== best.specificity) return next.specificity > best.specificity;
	return next.model.benchmarks.length > best.model.benchmarks.length;
}

/** Pick the primary coding benchmark, or null when the row has no DeepSWE 1.1. */
export function selectCodingBenchmark(
	model: LlmStatsBenchmarkModel | null
): CodingBenchmark | null {
	const row = model?.benchmarks.find(
		(benchmark) => benchmark.dataset_name === PRIMARY_CODING_BENCHMARK
	);
	if (!row || !Number.isFinite(row.score)) return null;

	// The leaderboard serves coding benchmark scores as 0-1 fractions. A value
	// above 1 is already a percentage, so it passes through.
	const score = Math.round(toDisplayScale(row.score) * 10) / 10;
	return {
		id: PRIMARY_CODING_BENCHMARK,
		label: PRIMARY_CODING_BENCHMARK_LABEL,
		score
	};
}

/**
 * The leaderboard's mixed scale, normalized for display: 0-1 fractions become
 * percentages, values above 1 are already on the 0-100 (or Elo/rating) scale.
 */
function toDisplayScale(score: number): number {
	return score <= 1 ? score * 100 : score;
}

/** One published llm-stats result, joined to the catalog model it belongs to. */
export interface PublishedLlmStatsBenchmark {
	/** Catalog model id (Go id, or a static plan's modelgrep id) this row joins on. */
	id: string;
	/** models.dev canonical id, or `id` when the catalog knows none. */
	canonicalId: string;
	/** Dataset name as llm-stats publishes it, e.g. "terminal-bench-2.1". */
	name: string;
	/** llm-stats names the dataset, so there is no separate metric qualifier. */
	metric: null;
	/** Score on the display scale (0-1 fractions scaled to 0-100). */
	score: number;
	/** True when `score` is a 0-100 percentage rather than a rating. */
	isPercentage: boolean;
	/** Reported by at least MIN_COVERAGE of the matched catalog models. */
	comparable: boolean;
	/** How many matched catalog models report this dataset. */
	coverage: number;
}

/**
 * Every published llm-stats benchmark for the catalog models that resolve to a
 * leaderboard row.
 *
 * Matching is the same strict matcher the Coding line uses, so a model never
 * inherits a sibling checkpoint's results. `comparable` is counted over the
 * MATCHED catalog models (not the whole leaderboard), mirroring how the
 * models.dev rows count coverage over the catalog universe.
 */
export function publishedLlmStatsBenchmarks(
	lookups: LlmStatsBenchmarkLookup[],
	models: LlmStatsBenchmarkModel[]
): PublishedLlmStatsBenchmark[] {
	const matches = matchedCatalogModels(lookups, models);
	const coverage = matchedDatasetCoverage(matches);
	return matches.flatMap(({ lookup, model }) => publishedRowsFor(lookup, model, coverage));
}

/** One catalog model resolved to its leaderboard row. */
interface CatalogBenchmarkMatch {
	lookup: LlmStatsBenchmarkLookup;
	model: LlmStatsBenchmarkModel;
}

/** Resolve each catalog model once: a duplicate id must not double-count coverage. */
function matchedCatalogModels(
	lookups: LlmStatsBenchmarkLookup[],
	models: LlmStatsBenchmarkModel[]
): CatalogBenchmarkMatch[] {
	const matches: CatalogBenchmarkMatch[] = [];
	const seen = new Set<string>();
	for (const lookup of lookups) {
		if (seen.has(lookup.id)) continue;
		seen.add(lookup.id);
		const model = matchLlmStatsBenchmarkModel(lookup, models);
		if (model) matches.push({ lookup, model });
	}
	return matches;
}

/**
 * How many DISTINCT matched models report each dataset.
 *
 * Counted per leaderboard model id, not per catalog lookup: a Go column and
 * its static-plan twin are one model, not two.
 */
function matchedDatasetCoverage(matches: CatalogBenchmarkMatch[]): Map<string, number> {
	const perModel = new Map<string, Set<string>>();
	for (const { model } of matches) {
		const names = perModel.get(model.model_id) ?? new Set<string>();
		for (const benchmark of model.benchmarks) names.add(benchmark.dataset_name);
		perModel.set(model.model_id, names);
	}

	const coverage = new Map<string, number>();
	for (const names of perModel.values()) {
		for (const name of names) coverage.set(name, (coverage.get(name) ?? 0) + 1);
	}
	return coverage;
}

/** One model's rows, deduped by dataset + normalized score. */
function publishedRowsFor(
	lookup: LlmStatsBenchmarkLookup,
	model: LlmStatsBenchmarkModel,
	coverage: Map<string, number>
): PublishedLlmStatsBenchmark[] {
	const rows: PublishedLlmStatsBenchmark[] = [];
	const seen = new Set<string>();
	for (const benchmark of model.benchmarks) {
		if (!Number.isFinite(benchmark.score)) continue;
		const score = toDisplayScale(benchmark.score);
		const key = `${benchmark.dataset_name}|${score}`;
		if (seen.has(key)) continue;
		seen.add(key);
		const count = coverage.get(benchmark.dataset_name) ?? 0;
		rows.push({
			id: lookup.id,
			canonicalId: lookup.canonicalId ?? lookup.id,
			name: benchmark.dataset_name,
			metric: null,
			score,
			isPercentage: score >= 0 && score <= 100,
			comparable: count >= MIN_COVERAGE,
			coverage: count
		});
	}
	return rows;
}

export function normalizeLlmStatsName(value: string): string {
	return modelIdentityKey(value);
}

/** `lab/model-1017` → `model-1017`, so the canonical suffix can join. */
function canonicalSuffix(canonicalId: string | null | undefined): string {
	if (!canonicalId) return '';
	const slash = canonicalId.lastIndexOf('/');
	return slash >= 0 ? canonicalId.slice(slash + 1) : canonicalId;
}

/** A date-refresh or contributor suffix on the SAME model. */
const VARIANT_SUFFIX = /^(?:\d{4}|contributor)$/;

function isVariant(a: string, b: string): boolean {
	if (a === b) return true;
	if (a.startsWith(b) && VARIANT_SUFFIX.test(a.slice(b.length))) return true;
	if (b.startsWith(a) && VARIANT_SUFFIX.test(b.slice(a.length))) return true;
	return false;
}
