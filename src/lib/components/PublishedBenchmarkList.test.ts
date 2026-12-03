import { describe, expect, it } from 'vite-plus/test';
import { render } from 'svelte/server';
import type { CanonicalBenchmarkRow } from '$lib/server/models';
import PublishedBenchmarkList from './PublishedBenchmarkList.svelte';

const rows: CanonicalBenchmarkRow[] = [
	{
		id: 'a',
		canonicalId: 'a',
		name: "Humanity's Last Exam",
		metric: 'pass@1',
		score: 37.7,
		isPercentage: true,
		comparable: false,
		coverage: 1
	},
	{
		id: 'a',
		canonicalId: 'a',
		name: 'BrowseComp',
		metric: 'accuracy',
		score: 91.2,
		isPercentage: true,
		comparable: true,
		coverage: 3
	}
];

function body(activeKey: string | null): string {
	return render(PublishedBenchmarkList, {
		props: { name: 'Model A', rows, activeKey, onHover: () => {} }
	}).body;
}

describe('PublishedBenchmarkList shared highlight', () => {
	it('stamps a stable key on every result', () => {
		const markup = body(null);
		expect(markup).toContain('data-benchmark-key="humanity\'s last exam"');
		expect(markup).not.toContain('bg-primary/10');
	});

	it('highlights the active result and dims the others', () => {
		const markup = body("humanity's last exam");
		const activeRow = markup.match(
			/<button[^>]*data-benchmark-key="humanity's last exam"[^>]*>/
		)?.[0];
		expect(activeRow).toContain('bg-primary/10 ring-1 ring-primary/20');
		expect(markup).toContain('font-semibold text-foreground');
		expect(markup).toContain('opacity-45');
	});
});
