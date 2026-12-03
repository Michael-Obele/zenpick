import { describe, expect, it } from 'vite-plus/test';
import { render } from 'svelte/server';
import type { CompareModel } from '$lib/compare-model';
import { EMPTY_BENCHMARKS } from '$lib/compare-model';
import SharedScoreRows from './SharedScoreRows.svelte';

const models = [
	{
		key: 'zed:a',
		plan: 'zed',
		id: 'a',
		name: 'Model A',
		benchmarks: {
			...EMPTY_BENCHMARKS,
			scienceScore: 95.6,
			agentScore: 92.4,
			designElo: 1424,
			instructionElo: 1483,
			lmarenaElo: 1469
		}
	},
	{ key: 'copilot:b', plan: 'copilot', id: 'b', name: 'Model B', benchmarks: EMPTY_BENCHMARKS }
] as unknown as CompareModel[];

describe('SharedScoreRows', () => {
	it('shows the published composites with readable Elo formatting', () => {
		const body = render(SharedScoreRows, { props: { models } }).body.replace(/\s+/g, ' ');
		for (const label of ['Science', 'Agents', 'Design Elo', 'Instruction Elo', 'LMArena Elo']) {
			expect(body).toContain(label);
		}
		expect(body).toContain('95.6');
		expect(body).toContain('92.4');
		expect(body).toContain('1,424');
		expect(body).toContain('1,483');
		expect(body).toContain('1,469');
	});

	it('renders a dash when the upstream block is absent', () => {
		const body = render(SharedScoreRows, { props: { models } }).body;
		expect(body.match(/—/g)?.length).toBeGreaterThanOrEqual(5);
	});
});
