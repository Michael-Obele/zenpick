import { describe, expect, it } from 'vite-plus/test';
import type { CatalogRow } from '$lib/catalog';
import {
	allRowsHidden,
	cleanHiddenKeys,
	hiddenCatalogRows,
	hiddenModelEntries,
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

describe('cleanHiddenKeys', () => {
	it('keeps trimmed, unique string keys', () => {
		expect(cleanHiddenKeys(['kimi', ' claude ', 'kimi', '', 3, null])).toEqual(['kimi', 'claude']);
	});

	it('degrades a missing or stale shape to nothing hidden', () => {
		expect(cleanHiddenKeys(undefined)).toEqual([]);
		expect(cleanHiddenKeys('kimi,claude')).toEqual([]);
	});
});

describe('toggleHiddenKey', () => {
	it('appends a key without disturbing the others', () => {
		expect(toggleHiddenKey(['kimi', 'claude'], 'glm')).toEqual(['kimi', 'claude', 'glm']);
	});

	it('removes a key', () => {
		expect(toggleHiddenKey(['kimi', 'claude', 'glm'], 'claude')).toEqual(['kimi', 'glm']);
		expect(toggleHiddenKey(['claude'], 'claude')).toEqual([]);
	});

	it('ignores a blank key', () => {
		expect(toggleHiddenKey(['kimi'], '  ')).toEqual(['kimi']);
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

describe('hiddenModelEntries', () => {
	const rows = [row('kimi', 'Kimi K3'), row('claude', 'Claude')];

	it('names catalog rows and still lists a stale key so it can be undone', () => {
		expect(hiddenModelEntries(rows, ['stale', 'claude'])).toEqual([
			{ key: 'claude', name: 'Claude' },
			{ key: 'stale', name: 'stale' }
		]);
	});

	it('is empty when nothing is stored', () => {
		expect(hiddenModelEntries(rows, [])).toEqual([]);
	});
});
