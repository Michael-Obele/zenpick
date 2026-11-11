import { describe, it, expect } from 'vite-plus/test';
import {
	buildGamefeelIndex,
	lookupGamefeel,
	normalizeGamefeelName,
	parseGamefeelCsv
} from './gamefeel';

const HEADER =
	'model,effort,lab,price_per_task_usd,create,bugfix,gamefeel,ideas,visuals,audio,re,avg,open_weights,re_test';

const CSV = [
	HEADER,
	'Deepseek V4.1-Flash,Max,DeepSeek,0.20,62,57,45,34,35,43,5.51,40.2,,',
	'Deepseek V4.1-Flash-1017,Max,DeepSeek,0.85,65,54,37,32,55,50,6.53,42.8,yes,',
	'Muse Spark 1.3-Contributor,Medium,Meta AI,0.80,33,50,15,15,25,25,0.7,23.4,no,',
	'Qwen-3.8-Flash,Max,Alibaba Qwen,0.02,55,55,50,42,27,40,12.97,40.3,yes,',
	'Qwen-3.8-Flash-Next,Max,Alibaba Qwen,0.02,55,55,50,42,27,40,12.97,40.4,yes,',
	'Sonnet-5.5,Medium,Anthropic,0.75,62,61,40,35,49,15,9.28,38.8,no,',
	'Sonnet-5.5,XHigh,Anthropic,3.20,63,62,48,39,53,20,14.26,42.8,no,',
	'Sonnet-5.5,Max,Anthropic,7.80,65,65,48,39,54,21,23.33,45,no,',
	'Gpt-6.1-Sol,High,OpenAI,,,,,,,,,,7.61,,,"Semi-private subset of the RE test, 748 tasks"'
].join('\n');

describe('parseGamefeelCsv', () => {
	it('parses scored rows, numbers, booleans and quoted notes', () => {
		const rows = parseGamefeelCsv(CSV);

		expect(rows).toHaveLength(8);
		expect(rows[1]).toMatchObject({
			model: 'Deepseek V4.1-Flash-1017',
			effort: 'Max',
			lab: 'DeepSeek',
			pricePerTaskUsd: 0.85,
			create: 65,
			bugfix: 54,
			overall: 42.8,
			openWeights: true
		});
		expect(rows[2].openWeights).toBe(false);
	});

	it('drops partial rows with no overall score', () => {
		const rows = parseGamefeelCsv(CSV);
		expect(rows.some((row) => row.model === 'Gpt-6.1-Sol')).toBe(false);
	});

	it('handles a quoted field containing a comma', () => {
		const rows = parseGamefeelCsv(
			[HEADER, 'Model X,Max,Lab,0.1,1,2,3,4,5,6,7,8.5,yes,"Semi-private subset, 748 tasks"'].join(
				'\n'
			)
		);
		expect(rows).toHaveLength(1);
		expect(rows[0].overall).toBe(8.5);
	});

	it('returns an empty list for an unknown header', () => {
		expect(parseGamefeelCsv('foo,bar\n1,2')).toEqual([]);
	});
});

describe('lookupGamefeel', () => {
	const index = buildGamefeelIndex(parseGamefeelCsv(CSV), Date.UTC(2026, 10, 11));

	it('prefers the dated 1017 row over the older base name', () => {
		const score = lookupGamefeel(index, {
			id: 'deepseek-v4.1-flash',
			name: 'DeepSeek V4.1 Flash 1017',
			displayName: 'DeepSeek V4.1 Flash 1017'
		});
		expect(score?.overall).toBe(42.8);
		expect(score?.effort).toBe('Max');
		expect(score?.capturedOn).toBe('2026-11-11');
	});

	it('matches an exact contributor name', () => {
		const score = lookupGamefeel(index, {
			id: 'muse-spark-1.3-contributor',
			name: 'Muse Spark 1.3 Contributor',
			displayName: null
		});
		expect(score?.overall).toBe(23.4);
	});

	it('returns null when the benchmark has no row for the model', () => {
		expect(
			lookupGamefeel(index, {
				id: 'muse-spark-1.2-contributor',
				name: 'Muse Spark 1.2 Contributor',
				displayName: null
			})
		).toBeNull();
	});

	it('does not absorb a different checkpoint with a non-variant suffix', () => {
		const score = lookupGamefeel(index, {
			id: 'qwen3.8-flash',
			name: 'Qwen3.8 Flash',
			displayName: null
		});
		expect(score?.overall).toBe(40.3);
	});

	it('picks the highest-scoring effort when a model has several rows', () => {
		const score = lookupGamefeel(index, {
			id: 'sonnet-5.5',
			name: 'Claude Sonnet 5.5',
			displayName: null
		});
		expect(score?.effort).toBe('Max');
		expect(score?.overall).toBe(45);
	});
});

describe('normalizeGamefeelName', () => {
	it('drops punctuation and case so ids and display names meet', () => {
		expect(normalizeGamefeelName('Deepseek V4.1-Flash-1017')).toBe('deepseekv41flash1017');
		expect(normalizeGamefeelName('muse-spark-1.3-contributor')).toBe('musespark13contributor');
	});
});
