import type { CatalogRow } from '$lib/catalog';

/**
 * User-curated model visibility for the catalog table.
 *
 * Hidden models are catalog row keys (`modelKey(id)`), not `plan:id` compare
 * keys: the table has ONE row per model across plans, so hiding a model hides
 * that row in every plan view. The set is persisted in localStorage (see
 * `$lib/stores/home-prefs`) rather than the URL, so it follows the browser
 * instead of the link.
 */

/**
 * Coerce whatever localStorage held into clean keys.
 *
 * Persisted state is user-editable and can outlive a shape change, so an old
 * string value or a non-string entry must degrade to "nothing hidden" instead
 * of crashing the homepage.
 */
export function cleanHiddenKeys(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return [
		...new Set(
			value
				.filter((key): key is string => typeof key === 'string')
				.map((key) => key.trim())
				.filter(Boolean)
		)
	];
}

/** Add or remove one key, preserving the stored order. Returns a new array. */
export function toggleHiddenKey(keys: string[], key: string): string[] {
	const clean = key.trim();
	if (!clean) return keys;
	return keys.includes(clean) ? keys.filter((k) => k !== clean) : [...keys, clean];
}

/** Rows hidden by the stored keys, in catalog order (not storage order). */
export function hiddenCatalogRows(rows: CatalogRow[], hiddenKeys: string[]): CatalogRow[] {
	if (hiddenKeys.length === 0) return [];
	const hidden = new Set(hiddenKeys);
	return rows.filter((row) => hidden.has(row.key));
}

/**
 * Every stored hidden key as a restorable entry.
 *
 * The catalog supplies the display name when it still carries the model;
 * a key whose model left the catalog is listed under its raw key instead of
 * silently disappearing. Otherwise a stale key could never be undone.
 */
export function hiddenModelEntries(
	rows: CatalogRow[],
	hiddenKeys: string[]
): { key: string; name: string }[] {
	if (hiddenKeys.length === 0) return [];
	const inCatalog = hiddenCatalogRows(rows, hiddenKeys).map((row) => ({
		key: row.key,
		name: row.name
	}));
	const known = new Set(inCatalog.map((entry) => entry.key));
	const leftovers = hiddenKeys.filter((key) => !known.has(key)).map((key) => ({ key, name: key }));
	return [...inCatalog, ...leftovers];
}

/** The rows the table, its counts and its rankings are allowed to see. */
export function visibleCatalogRows(rows: CatalogRow[], hiddenKeys: string[]): CatalogRow[] {
	if (hiddenKeys.length === 0) return rows;
	const hidden = new Set(hiddenKeys);
	return rows.filter((row) => !hidden.has(row.key));
}

/** Distinguishes "every model was hidden" from a catalog that never loaded. */
export function allRowsHidden(rows: CatalogRow[], hiddenKeys: string[]): boolean {
	return rows.length > 0 && visibleCatalogRows(rows, hiddenKeys).length === 0;
}
