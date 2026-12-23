import { describe, it, expect } from 'vite-plus/test';
import {
	matchLlmStatsBenchmarkModel,
	normalizeLlmStatsName,
	publishedLlmStatsBenchmarks,
	selectCodingBenchmark,
	type LlmStatsBenchmarkModel
} from './llm-stats-benchmarks';

const models: LlmStatsBenchmarkModel[] = [
	{
		model_id: 'deepseek-v4.1-flash-1017',
		name: 'DeepSeek-V4.1-Flash-1017',
		benchmarks: [
			{ dataset_name: 'deepswe-1.1', score: 0.77 },
			{ dataset_name: 'terminal-bench-4.0', score: 0.423 }
		]
	},
	{
		model_id: 'deepseek-v4-pro-0813',
		name: 'DeepSeek-V4-Pro-0813',
		benchmarks: [{ dataset_name: 'terminal-bench-2.1', score: 0.879 }]
	},
	{
		model_id: 'muse-spark-1.3',
		name: 'Muse Spark 1.3',
		benchmarks: [
			{ dataset_name: 'deepswe-1.1', score: 0.754 },
			{ dataset_name: 'terminal-bench-2.1', score: 0.888 }
		]
	},
	{
		model_id: 'muse-spark-1.2',
		name: 'Muse Spark 1.2',
		benchmarks: [{ dataset_name: 'deepswe-1.1', score: 0.593 }]
	},
	{
		model_id: 'hy4-preview',
		name: 'Hy4 Preview',
		benchmarks: [{ dataset_name: 'deepswe-1.1', score: 0.62 }]
	},
	{
		model_id: 'qwen3.8-max',
		name: 'Qwen3.8 Max',
		benchmarks: [{ dataset_name: 'terminal-bench-2.1', score: 0.866 }]
	}
];

describe('matchLlmStatsBenchmarkModel', () => {
	it('matches the dated DeepSeek refresh and keeps the 1017 row', () => {
		const match = matchLlmStatsBenchmarkModel(
			{
				id: 'deepseek-v4.1-flash',
				name: 'DeepSeek V4.1 Flash 1017',
				displayName: 'DeepSeek V4.1 Flash 1017',
				canonicalId: 'deepseek/deepseek-v4.1-flash-1017'
			},
			models
		);
		expect(match?.model_id).toBe('deepseek-v4.1-flash-1017');
	});

	it('matches a contributor tier whose leaderboard name drops the suffix', () => {
		const match = matchLlmStatsBenchmarkModel(
			{ id: 'muse-spark-1.2-contributor', name: 'Muse Spark 1.2 Contributor' },
			models
		);
		expect(match?.model_id).toBe('muse-spark-1.2');
	});

	it('matches a 4-digit dated refresh', () => {
		const match = matchLlmStatsBenchmarkModel(
			{ id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro' },
			models
		);
		expect(match?.model_id).toBe('deepseek-v4-pro-0813');
	});

	it('does not absorb a preview checkpoint into the base model', () => {
		expect(matchLlmStatsBenchmarkModel({ id: 'hy4', name: 'Hy4' }, models)).toBeNull();
	});
});

describe('selectCodingBenchmark', () => {
	it('returns DeepSWE 1.1 on the 0-100 display scale', () => {
		const match = matchLlmStatsBenchmarkModel(
			{ id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash 1017' },
			models
		);
		expect(selectCodingBenchmark(match)).toEqual({
			id: 'deepswe-1.1',
			label: 'DeepSWE 1.1',
			score: 77
		});
	});

	it('returns the Muse 1.3 score', () => {
		const match = matchLlmStatsBenchmarkModel(
			{ id: 'muse-spark-1.3-contributor', name: 'Muse Spark 1.3 Contributor' },
			models
		);
		expect(selectCodingBenchmark(match)?.score).toBe(75.4);
	});

	it('returns null when the row has no DeepSWE 1.1', () => {
		const match = matchLlmStatsBenchmarkModel({ id: 'qwen3.8-max', name: 'Qwen3.8 Max' }, models);
		expect(selectCodingBenchmark(match)).toBeNull();
	});

	it('passes through an already-percentage score', () => {
		const match: LlmStatsBenchmarkModel = {
			model_id: 'x',
			name: 'X',
			benchmarks: [{ dataset_name: 'deepswe-1.1', score: 77 }]
		};
		expect(selectCodingBenchmark(match)?.score).toBe(77);
	});
});

describe('normalizeLlmStatsName', () => {
	it('joins ids and display names across punctuation', () => {
		expect(normalizeLlmStatsName('DeepSeek-V4.1-Flash-1017')).toBe('deepseekv41flash1017');
		expect(normalizeLlmStatsName('DeepSeek V4.1 Flash 1017')).toBe('deepseekv41flash1017');
	});
});

describe('publishedLlmStatsBenchmarks', () => {
	const lookups = [
		{
			id: 'deepseek-v4.1-flash',
			name: 'DeepSeek V4.1 Flash 1017',
			canonicalId: 'deepseek/deepseek-v4.1-flash-1017'
		},
		// The same catalog id twice must not double-count coverage.
		{ id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash 1017' },
		{ id: 'muse-spark-1.3-contributor', name: 'Muse Spark 1.3 Contributor' },
		{ id: 'muse-spark-1.2-contributor', name: 'Muse Spark 1.2 Contributor' },
		{ id: 'qwen3.8-max', name: 'Qwen3.8 Max' }
	];

	it('emits every benchmark for every matched model', () => {
		const rows = publishedLlmStatsBenchmarks(lookups, models);
		const deepseek = rows.filter((row) => row.id === 'deepseek-v4.1-flash');
		expect(deepseek.map((row) => row.name)).toEqual(['deepswe-1.1', 'terminal-bench-4.0']);
		expect(deepseek[0]).toMatchObject({
			canonicalId: 'deepseek/deepseek-v4.1-flash-1017',
			metric: null,
			score: 77,
			isPercentage: true
		});
	});

	it('counts coverage over distinct matched catalog models', () => {
		const rows = publishedLlmStatsBenchmarks(lookups, models);
		const deepswe = rows.find((row) => row.name === 'deepswe-1.1');
		const terminal = rows.find((row) => row.name === 'terminal-bench-2.1');
		expect(deepswe).toMatchObject({ coverage: 3, comparable: true });
		expect(terminal).toMatchObject({ coverage: 2, comparable: false });
	});

	it('falls back to the catalog id when there is no canonical id', () => {
		const rows = publishedLlmStatsBenchmarks(
			[{ id: 'muse-spark-1.3-contributor', name: 'Muse Spark 1.3 Contributor' }],
			models
		);
		expect(rows[0].canonicalId).toBe('muse-spark-1.3-contributor');
	});

	it('emits nothing for an unmatched or preview model', () => {
		expect(publishedLlmStatsBenchmarks([{ id: 'hy4', name: 'Hy4' }], models)).toEqual([]);
	});
});
