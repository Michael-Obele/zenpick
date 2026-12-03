import { describe, expect, it } from 'vite-plus/test';
import type { CatalogRow } from '$lib/catalog';
import {
	allRowsHidden,
	hiddenCatalogRows,
	parseHiddenKeys,
	toggleHiddenKey,
	visibleCatalogRows
} from './hidden-models';

function row(key: string, name: string): CatalogRow {
	return {
		key,
		id: key,
		name,
		provider: '',
		contextWindow: null,
		intelligence: null,
		coding: null,
		description: null,
		modelgrepId: null,
		plans: [],
		go: null
	};
}

describe('parseHiddenKeys', () => {
	it('splits a URL value into trimmed, unique keys', () => {
		expect(parseHiddenKeys('kimi, claude, kimi,, ')).toEqual(['kimi', 'claude']);
	});

	it('treats a missing or empty value as nothing hidden', () => {
		expect(parseHiddenKeys(null)).toEqual([]);
		expect(parseHiddenKeys('')).toEqual([]);
	});
});

describe('toggleHiddenKey', () => {
	it('appends a key without disturbing the others', () => {
		expect(toggleHiddenKey('kimi,claude', 'glm')).toBe('kimi,claude,glm');
	});

	it('removes a key and returns a clean URL value', () => {
		expect(toggleHiddenKey('kimi,claude,glm', 'claude')).toBe('kimi,glm');
		expect(toggleHiddenKey('claude', 'claude')).toBe('');
	});

	it('ignores a blank key', () => {
		expect(toggleHiddenKey('kimi', '  ')).toBe('kimi');
	});
});

describe('catalog visibility', () => {
	const rows = [row('kimi', 'Kimi K3'), row('claude', 'Claude'), row('glm', 'GLM')];

	it('removes hidden rows from the visible set', () => {
		expect(visibleCatalogRows(rows, ['claude']).map((r) => r.key)).toEqual(['kimi', 'glm']);
		expect(visibleCatalogRows(rows, [])).toBe(rows);
	});

	it('distinguishes an all-hidden catalog from an empty one', () => {
		expect(
			allRowsHidden(
				rows,
				rows.map((r) => r.key)
			)
		).toBe(true);
		expect(allRowsHidden([], ['kimi'])).toBe(false);
	});

	it('reports hidden rows in catalog order for the restore menu', () => {
		const hidden = hiddenCatalogRows(rows, ['glm', 'kimi', 'not-in-catalog']);
		expect(hidden.map((r) => [r.key, r.name])).toEqual([
			['kimi', 'Kimi K3'],
			['glm', 'GLM']
		]);
	});
});
