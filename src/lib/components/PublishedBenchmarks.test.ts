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

describe('PublishedBenchmarks shared hover state', () => {
	it('renders every column’s list and explains the cross-column highlight', () => {
		const body = render(PublishedBenchmarks, { props: { models, canonical } }).body;
		expect(body).toContain('Model A · 1 result');
		expect(body).toContain('Model B · 1 result');
		expect(body).toContain('Hover or focus a result to line up that benchmark across the columns');
		expect(body.match(/data-benchmark-key="browsecomp"/g)).toHaveLength(2);
	});
});
