import { describe, expect, it } from 'vite-plus/test';
import { render } from 'svelte/server';
import type { CompareModel } from '$lib/compare-model';
import type { CanonicalBenchmarkRow } from '$lib/server/models';
import PublishedBenchmarks from './PublishedBenchmarks.svelte';

/** Only the fields this grid reads: a column's name and its Go id. */
const models = [
	{ key: 'go:a', name: 'Model A', go: { id: 'a' } },
	{ key: 'go:b', name: 'Model B', go: { id: 'b' } }
] as unknown as CompareModel[];

const canonical: CanonicalBenchmarkRow[] = [
	{
		id: 'a',
		canonicalId: 'a',
		name: 'BrowseComp',
		metric: 'accuracy',
		score: 91.2,
		isPercentage: true,
		comparable: true,
		coverage: 3
	},
	{
		id: 'b',
		canonicalId: 'b',
		name: 'BrowseComp',
		metric: 'pass@1',
		score: 83.4,
		isPercentage: true,
		comparable: true,
		coverage: 3
	}
];

describe('PublishedBenchmarks canonical join', () => {
	it('also lists benchmarks for a static-plan model with no Go row', () => {
		const staticModels = [
			{
				key: 'zed:c',
				name: 'Static Model',
				go: null,
				modelgrepId: 'openai/gpt-5.5'
			}
		] as unknown as CompareModel[];
		const staticCanonical: CanonicalBenchmarkRow[] = [
			{
				id: 'another-go-model',
				canonicalId: 'openai/gpt-5.5',
				name: "Agents' Last Exam",
				metric: 'pass@1',
				score: 50.3,
				isPercentage: true,
				comparable: true,
				coverage: 3
			}
		];
		const body = render(PublishedBenchmarks, {
			props: { models: staticModels, canonical: staticCanonical }
		}).body;

		expect(body).toContain('Static Model · 1 result');
		expect(body).toContain("Agents' Last Exam");
	});
});

describe('PublishedBenchmarks spelling tolerance', () => {
	it('joins a static model id to canonical rows with another spelling', () => {
		const models = [
			{ key: 'zed:g', name: 'Grok', go: null, modelgrepId: 'x-ai/grok-4.7' }
		] as unknown as CompareModel[];
		const canonical: CanonicalBenchmarkRow[] = [
			{
				id: 'xai/grok-4.7',
				canonicalId: 'xai/grok-4.7',
				name: 'Terminal-Bench',
				metric: 'success rate',
				score: 58.4,
				isPercentage: true,
				comparable: true,
				coverage: 3
			}
		];
		const body = render(PublishedBenchmarks, {
			props: { models, canonical }
		}).body;

		expect(body).toContain('Grok · 1 result');
		expect(body).toContain('Terminal-Bench');
	});
});

describe('PublishedBenchmarks shared hover state', () => {
	it('renders every column’s list and explains the cross-column highlight', () => {
		const body = render(PublishedBenchmarks, {
			props: { models, canonical }
		}).body;
		expect(body).toContain('Model A · 1 result');
		expect(body).toContain('Model B · 1 result');
		expect(body).toContain('Hover or focus a result to line up that');
		expect(body).toContain('click it to pin the highlight');
		expect(body.match(/data-benchmark-key="browsecomp"/g)).toHaveLength(2);
	});
});

describe('PublishedBenchmarks llm-stats rows', () => {
	it('joins a static model with no modelgrep id by its plan id', () => {
		const staticModels = [
			{
				key: 'copilot:mai',
				id: 'mai-code-1.1-flash',
				name: 'MAI Code',
				go: null,
				modelgrepId: null
			}
		] as unknown as CompareModel[];
		const llmRows: CanonicalBenchmarkRow[] = [
			{
				id: 'mai-code-1.1-flash',
				canonicalId: 'mai-code-1.1-flash',
				name: 'gpqa',
				metric: null,
				score: 28.18,
				isPercentage: true,
				comparable: false,
				coverage: 1,
				source: 'llm-stats'
			}
		];
		const body = render(PublishedBenchmarks, {
			props: { models: staticModels, canonical: llmRows }
		}).body;

		expect(body).toContain('MAI Code · 1 result');
		expect(body).toContain('gpqa');
		expect(body).toContain('llm-stats');
	});
});
