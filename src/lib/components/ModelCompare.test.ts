import { describe, expect, it } from 'vite-plus/test';
import { render } from 'svelte/server';
import ModelCompare from './ModelCompare.svelte';
import { buildCatalogRows } from '$lib/catalog';
import { resolveCompareEntries } from '$lib/compare-selection';
import { toCompareModels } from '$lib/compare-model';
import type { StackModel, StackPlan } from '$lib/stack/plans';
import type { CanonicalBenchmarkRow } from '$lib/server/models';
import type { GamefeelScore } from '$lib/gamefeel';
import { makeBenchmarks, makeGoModel, makePricing } from '$lib/test/fixtures';

/**
 * The full grid must render the same rows for every plan. The old split
 * (`ModelCompare` for Go, `PlanCompare` for everything else) is what left Zed
 * and Copilot without the rich table, so this fixture deliberately mixes one
 * Go column with one Zed column.
 */

const go = makeGoModel({
	id: 'go-model',
	name: 'Go Model',
	displayName: 'Go Model',
	provider: 'Acme',
	pricing: makePricing({
		inputPricePerM: 2,
		outputPricePerM: 10,
		cachedReadPerM: 0.1
	}),
	contextWindow: 200_000,
	addedToGo: '2026-07-22',
	benchmarks: makeBenchmarks({
		coding: 55,
		reasoning: 60,
		math: 50,
		sweBenchVerified: 0.5
	})
});

function stackModel(partial: Partial<StackModel> = {}): StackModel {
	return {
		id: 'zed-model',
		name: 'Zed Model',
		provider: 'Anthropic',
		pricing: { inputPricePerM: 3, outputPricePerM: 15, cachedReadPerM: 0.3 },
		contextWindow: 1_000_000,
		intelligence: 55,
		coding: 40,
		benchmarks: makeBenchmarks({
			coding: 40,
			reasoning: 55,
			math: 44.5,
			sweBenchVerified: 0.61
		}),
		capabilities: null,
		openWeight: false,
		speed: null,
		tags: [],
		llmStatsId: 'claude-sonnet-5-5',
		...partial
	};
}

function staticPlan(models: StackModel[]): StackPlan {
	return {
		id: 'zed',
		name: 'Zed Pro',
		monthlyPriceUsd: 10,
		includedUsd: 5,
		allowance: '',
		caveat: '',
		sources: [],
		verifiedOn: null,
		models
	};
}

function gamefeelScore(partial: Partial<GamefeelScore> = {}): GamefeelScore {
	return {
		model: 'Go Model',
		effort: 'Max',
		lab: 'Acme',
		pricePerTaskUsd: 0.85,
		create: 65,
		bugfix: 54,
		gamefeel: 37,
		ideas: 32,
		visuals: 55,
		audio: 50,
		re: 6.5,
		overall: 42.8,
		openWeights: true,
		capturedOn: '2026-11-11',
		...partial
	};
}

const rows = buildCatalogRows([go], [staticPlan([stackModel()])]);
const models = toCompareModels(resolveCompareEntries(rows, ['go:go-model', 'zed:zed-model']));

function renderBody(props: { models: typeof models; canonical?: CanonicalBenchmarkRow[] }): string {
	return render(ModelCompare, {
		props: { ...props, onRemove: () => {}, onMove: () => {} }
	})
		.body.replaceAll(/<!--[\s\S]*?-->/g, '')
		.replace(/\s+/g, ' ');
}

function markup(): string {
	return renderBody({ models });
}

describe('ModelCompare', () => {
	it('renders one full-grid column per plan with a plan badge', () => {
		const body = markup();

		expect(models).toHaveLength(2);
		expect(body).toContain('Go Model');
		expect(body).toContain('Zed Model');
		expect(body).toContain('OpenCode Go');
		expect(body).toContain('Zed Pro');
	});

	it('renders the same benchmark rows for a static-plan column', () => {
		const body = markup();

		expect(body).toContain('Coding');
		expect(body).toContain('Math');
		expect(body).toContain('SciCode');
		// Zed's blended math and SciCode values must reach the full grid.
		expect(body).toContain('44.5');
		expect(body).toContain('61.0');
	});

	it('keeps Go-only rows available in a mixed comparison', () => {
		const body = markup();

		// The Go column owns quota rows; the Zed column reads a dash there
		// instead of pretending the plan publishes them.
		expect(body).toContain('Req / 5h');
		expect(body).toContain('100');
	});

	it('shows when the Go model was added to Go', () => {
		const body = markup();

		expect(body).toContain('Added to Go');
		expect(body).toContain('2026-07-22');
	});

	it('omits the date (dash) when the sweep has no entry for a Go model', () => {
		const undatedGo = makeGoModel({ ...go, addedToGo: null });
		const undatedRows = buildCatalogRows([undatedGo], [staticPlan([stackModel()])]);
		const undatedModels = toCompareModels(
			resolveCompareEntries(undatedRows, ['go:go-model', 'zed:zed-model'])
		);

		const body = renderBody({ models: undatedModels });

		expect(body).toContain('Added to Go');
		expect(body).not.toContain('2026-07-22');
	});

	it('renders plan economics for a static-plan column', () => {
		const body = markup();

		// Zed's $5 allowance: $17.03 per 100 requests, 341% of the allowance,
		// about 29 requests/month, and a fast price burn (3 + 15 per 1M).
		expect(body).toContain('Cost / 100');
		expect(body).toContain('Allowance / 100');
		expect(body).toContain('Requests / month');
		expect(body).toContain('Price burn');
		expect(body).toContain('$17.03');
		expect(body).toContain('341%');
		expect(body).toContain('29');
		expect(body).toContain('Fast burn');
	});

	it('labels derived request figures as estimates', () => {
		const text = markup()
			.replace(/<[^>]*>/g, ' ')
			.replace(/\s+/g, ' ');

		// Week/month quota figures are 5h-based only where no published count exists.
		expect(text).toMatch(/Req \/ week(?:\s+Tie)?\s+5h-based where no published count exists/);
		expect(text).toMatch(/Req \/ month(?:\s+Tie)?\s+5h-based where no published count exists/);
		expect(text).toMatch(
			/Requests \/ month(?:\s+Tie)?\s+Go: 5h-based where no published count; plans: estimated/
		);
		expect(text).not.toContain('estimated from 5h');
		expect(text).not.toContain('Go: published; plans: estimated');
	});

	it('labels remove and reorder controls with the model and its plan', () => {
		const body = markup();

		expect(body).toContain('Remove Zed Model (Zed Pro) from comparison');
		expect(body).toContain('Move Zed Model (Zed Pro) one column left');
	});

	it('renders Gamefeel as its own benchmark with create and bugfix sub-scores', () => {
		const gamefeelGo = makeGoModel({
			...go,
			gamefeel: gamefeelScore()
		});
		const gamefeelRows = buildCatalogRows([gamefeelGo], [staticPlan([stackModel()])]);
		const gamefeelModels = toCompareModels(
			resolveCompareEntries(gamefeelRows, ['go:go-model', 'zed:zed-model'])
		);
		const body = renderBody({ models: gamefeelModels });

		expect(body).toContain('Gamefeel v1.4');
		expect(body).toContain('Gamefeel · Coding create');
		expect(body).toContain('Gamefeel · Coding bugfix');
		expect(body).toContain('42.8');
		expect(body).toContain('65.0');
		expect(body).toContain('54.0');
		expect(body).toContain('2026-11-11');
	});

	it('marks an llm-stats coding value as an estimate', () => {
		const estimateGo = makeGoModel({
			...go,
			benchmarks: makeBenchmarks({
				coding: 50,
				reasoning: 60,
				math: 50,
				sweBenchVerified: 0.5,
				_meta: {
					coding: { source: 'llm-stats', estimate: true },
					reasoning: { source: 'modelgrep' },
					math: { source: 'modelgrep' },
					sweBenchVerified: { source: 'modelgrep' }
				}
			})
		});
		const estimateRows = buildCatalogRows([estimateGo], [staticPlan([stackModel()])]);
		const estimateModels = toCompareModels(
			resolveCompareEntries(estimateRows, ['go:go-model', 'zed:zed-model'])
		);

		expect(renderBody({ models: estimateModels })).toContain('est.');
	});

	it('lists published benchmarks per model without merging metrics', () => {
		const goTwo = makeGoModel({ ...go, id: 'go-two', name: 'Go Two' });
		const twoRows = buildCatalogRows([go, goTwo], [staticPlan([stackModel()])]);
		const twoModels = toCompareModels(resolveCompareEntries(twoRows, ['go:go-model', 'go:go-two']));
		const canonical: CanonicalBenchmarkRow[] = [
			{
				id: 'go-model',
				canonicalId: 'acme/one',
				name: 'Terminal-Bench',
				metric: null,
				score: 42.3,
				isPercentage: true,
				comparable: false,
				coverage: 2
			},
			{
				id: 'go-two',
				canonicalId: 'acme/two',
				name: 'Terminal-Bench',
				metric: 'pass@1',
				score: 88.8,
				isPercentage: true,
				comparable: true,
				coverage: 5
			}
		];
		const body = renderBody({ models: twoModels, canonical });

		expect(body).toContain('Published benchmarks');
		expect(body).toContain('42.3%');
		expect(body).toContain('88.8%');
		expect(body).toContain('pass@1');
	});
});
