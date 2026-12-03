import type { CatalogRow } from '$lib/catalog';

/**
 * User-curated model visibility for the catalog table.
 *
 * Hidden models are catalog row keys (`modelKey(id)`), not `plan:id` compare
 * keys: the table has ONE row per model across plans, so hiding a model hides
 * that row in every plan view. The set lives in `?hidden=` next to `q`, `need`
 * and `plan` — the URL is the table's source of truth, which makes a hidden
 * choice shareable, restorable and correct under SSR (no hydration flash).
 */

/** Split `?hidden=id1,id2` into stable keys, dropping blanks and duplicates. */
export function parseHiddenKeys(value: string | null | undefined): string[] {
	if (!value) return [];
	return [
		...new Set(
			value
				.split(',')
				.map((key) => key.trim())
				.filter(Boolean)
		)
	];
}

/**
 * Add or remove one key, preserving the stored order. Returns the next URL
 * value (`''` when nothing is hidden), so callers can assign it straight back.
 */
export function toggleHiddenKey(value: string, key: string): string {
	const clean = key.trim();
	if (!clean) return value;
	const keys = parseHiddenKeys(value);
	const next = keys.includes(clean) ? keys.filter((k) => k !== clean) : [...keys, clean];
	return next.join(',');
}

/** Rows hidden by the current URL value, in catalog order (not URL order). */
export function hiddenCatalogRows(rows: CatalogRow[], hiddenKeys: string[]): CatalogRow[] {
	if (hiddenKeys.length === 0) return [];
	const hidden = new Set(hiddenKeys);
	return rows.filter((row) => hidden.has(row.key));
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
