/** Fetches Go pricing data from the official OpenCode docs page. */

import { parse, type HTMLElement as NodeHtmlElement } from 'node-html-parser';
import type {
	ModelPricing,
	GoModelEntry,
	UsageLimits,
	CatalogAudit,
	PlanTier
} from '$lib/types/models';
import { cacheGet, cacheSet, GO_DOCS_PRICING_TTL } from '$lib/cache';
import { modelIdentityKey } from '$lib/model-identity';
import { goIdToName } from './opencode-go';

// Pricing lives in the v2 docs; the request-window limits now live on the
// interactive Console page. The Console puts BOTH plans in one row, tagged by
// data-plan="go" / "go-plus" — the docs page no longer publishes a limits table.
const GO_DOCS_URL = 'https://opencode.ai/v2/docs/console/go';
const GO_CONSOLE_URL = 'https://opencode.ai/console/go';
const GO_API_BASE = 'https://opencode.ai/zen/go/v1';
const CACHE_KEY = 'go-docs-data';

/**
 * Normalize a display name for matching.
 * Strips hyphens, spaces AND dots, lowercases, removes "v" prefix from version
 * numbers.
 *
 * Dots matter: version separators are not consistent across the two sources.
 * The API writes `claude-haiku-5-5` (hyphen) while the docs write
 * "Claude Haiku 5.5" (dot) — without collapsing both, the docs row fails to
 * match any Go ID and the model is silently dropped from the catalog.
 */
export function normalizeName(name: string): string {
	return modelIdentityKey(name).replace(/^v(\d)/, '$1');
}

/**
 * Fetch current Go model IDs from the API and build a dynamic
 * display-name → model-ID map. No hardcoded model list.
 */
async function buildNameToIdMap(): Promise<Map<string, string>> {
	let goModels: GoModelEntry[];
	try {
		const res = await fetch(`${GO_API_BASE}/models`);
		if (!res.ok) {
			console.error(`[go-docs] Go API returned ${res.status}: ${res.statusText}`);
			return new Map();
		}
		const json = await res.json();
		goModels = json.data as GoModelEntry[];
	} catch (e) {
		console.error('[go-docs] failed to fetch Go models:', e);
		return new Map();
	}

	const map = new Map<string, string>();
	for (const model of goModels) {
		const name = goIdToName(model.id);
		map.set(normalizeName(name), model.id);
		map.set(normalizeName(model.id), model.id);
	}
	return map;
}

/**
 * Try to match a docs-page display name (e.g. "MiMo V2.5", "Qwen3.7 Plus")
 * to a Go model ID using the provided name map.
 */
export function matchDisplayName(docsName: string, map: Map<string, string>): string | null {
	const normalized = normalizeName(docsName);
	const exact = map.get(normalized);
	if (exact) return exact;

	// For parenthetical variants like "Qwen3.7 Plus (≤ 256K tokens)", strip the parens and retry
	const parenIdx = docsName.indexOf('(');
	if (parenIdx > 0) {
		const baseName = docsName.substring(0, parenIdx).trim();
		const baseNormalized = normalizeName(baseName);
		const baseMatch = map.get(baseNormalized);
		if (baseMatch) return baseMatch;
	}

	// Try substring: check if any known name is contained in or contains the docs name
	for (const [normKey, goId] of map) {
		if (normKey.includes(normalized) || normalized.includes(normKey)) {
			return goId;
		}
	}

	return null;
}

/** Parse a dollar amount string like "$1.40" or "$0.0028" to a number. */
export function parsePrice(s: string): number | null {
	const trimmed = s.trim();
	// The docs page prints "Free" for zero-cost models (e.g. LongCat 2.5 Preview
	// Free). Treat it as $0 so the pricing row is KEPT — otherwise parseFloat
	// returns NaN and the row is dropped, leaving the model stuck at "unknown".
	if (/^free$/i.test(trimmed)) return 0;
	const cleaned = trimmed.replace(/[$,]/g, '');
	const n = parseFloat(cleaned);
	return isNaN(n) ? null : n;
}

/**
 * Combined Go docs data: pricing (per 1M tokens) from the docs page plus usage
 * limits (estimated request counts per quota window) from the Console table.
 */
export interface GoDocsData {
	pricing: Record<string, ModelPricing>;
	/** Per-plan request allowances: `go` is the $10 plan, `plus` is Go Plus. */
	usageLimits: Record<PlanTier, Record<string, UsageLimits>>;
	/**
	 * Official model IDs scraped from the limits table (now on the Console).
	 * Used as the source of truth to filter out deprecated/unlisted models
	 * that the API still returns but the docs no longer endorse.
	 */
	officialModelIds: Set<string>;
	/** Docs↔API reconciliation — see CatalogAudit. Surfaced on /debug. */
	audit: CatalogAudit;
}

/** Empty audit for the failure paths (docs or API unreachable). */
function emptyAudit(): CatalogAudit {
	return {
		apiCount: 0,
		docsRows: 0,
		matchedRows: 0,
		unmatchedDocsRows: [],
		pricedButUnlisted: [],
		listedButUnpriced: [],
		apiNotListed: [],
		officialModelIds: [],
		modelsDevOnly: [],
		modelsDevMissing: []
	};
}

/** Empty GoDocsData for the failure paths (docs or API unreachable). */
export function emptyGoDocsData(): GoDocsData {
	return {
		pricing: {},
		usageLimits: { go: {}, plus: {} },
		officialModelIds: new Set(),
		audit: emptyAudit()
	};
}

/**
 * Fetch combined Go docs data (pricing + usage limits) from the OpenCode
 * docs page (cached). Returns cached data instantly; refreshes in background
 * if stale.
 */
export async function fetchGoDocsData(): Promise<GoDocsData> {
	const cached = cacheGet<GoDocsData>(CACHE_KEY);

	if (cached && !cached.stale) {
		return cached.data;
	}

	if (cached && cached.stale) {
		refreshGoDocsData().catch((e) => {
			console.error('[go-docs] background refresh failed:', e);
		});
		return cached.data;
	}

	return await refreshGoDocsData();
}

/** Backward-compatible accessor: just the pricing map. */
export function fetchGoDocsPricing(): Promise<Record<string, ModelPricing>> {
	return fetchGoDocsData().then((d) => d.pricing);
}

/**
 * Re-reads the per-plan request windows after the docs HTML changed: the
 * Console prints "∞" for free models where the docs used "Unlimited".
 */
export function fetchGoDocsUsageLimits(): Promise<Record<PlanTier, Record<string, UsageLimits>>> {
	return fetchGoDocsData().then((d) => d.usageLimits);
}

/** Parse an integer that may contain thousands separators (e.g. "30,100"). */
export function parseCount(s: string): number | null {
	const cleaned = s.replace(/[,\s]/g, '').trim();
	if (!/^\d+$/.test(cleaned)) return null;
	const n = parseInt(cleaned, 10);
	return Number.isNaN(n) ? null : n;
}

/**
 * Parse one usage-limits row into UsageLimits, or null when the row carries no
 * usable counts. Free preview models publish "Unlimited" instead of numbers —
 * recorded with unlimited=true so the burn engine treats them as zero-burn
 * instead of dropping the row (which produced a misleading "Unknown" badge).
 */
export function parseUsageLimitsRow(cells: string[]): UsageLimits | null {
	if ([cells[1], cells[2], cells[3]].some((c) => /unlimited|∞/i.test(c))) {
		return {
			requestsPer5h: 0,
			requestsPerWeek: 0,
			requestsPerMonth: 0,
			unlimited: true
		};
	}
	const per5h = parseCount(cells[1]);
	if (per5h == null) return null;
	return {
		requestsPer5h: per5h,
		requestsPerWeek: parseCount(cells[2]) ?? 0,
		requestsPerMonth: parseCount(cells[3]) ?? 0,
		unlimited: false
	};
}

/**
 * The Console publishes only the 5-hour estimate. The official docs state
 * that the 5-hour allowance is 20% of the monthly allowance and the weekly
 * allowance is 50% of the monthly allowance.
 */
const FIVE_HOUR_ALLOWANCE_SHARE = 0.2;
const WEEKLY_ALLOWANCE_SHARE = 0.5;

/**
 * Derive the windows the Console omits from its published 5h figure. Explicit
 * week/month counts (legacy docs tables carry them) and unlimited rows win.
 * Pure: never mutates the input.
 */
export function deriveMissingWindows(limits: UsageLimits): UsageLimits {
	if (limits.unlimited) return { ...limits };
	return {
		...limits,
		requestsPerWeek:
			limits.requestsPerWeek ||
			Math.round((limits.requestsPer5h * WEEKLY_ALLOWANCE_SHARE) / FIVE_HOUR_ALLOWANCE_SHARE),
		requestsPerMonth:
			limits.requestsPerMonth || Math.round(limits.requestsPer5h / FIVE_HOUR_ALLOWANCE_SHARE)
	};
}

/** Parse one pricing row into ModelPricing, or null when prices are missing. */
export function parsePricingRow(cells: string[]): ModelPricing | null {
	const inputPrice = parsePrice(cells[1]);
	const outputPrice = parsePrice(cells[2]);
	if (inputPrice == null || outputPrice == null) return null;
	return {
		inputPricePerM: inputPrice,
		outputPricePerM: outputPrice,
		cachedReadPerM: parsePrice(cells[3]),
		source: 'go-docs'
	};
}

/** Build the docs↔API reconciliation report (pure — see CatalogAudit). */
export function buildCatalogAudit(input: {
	apiIds: Set<string>;
	docsRows: number;
	unmatchedDocsRows: { name: string; table: 'pricing' | 'usage' }[];
	matchedGoIds: Set<string>;
	pricingIds: string[];
	usageIds: string[];
	officialModelIds: Set<string>;
}): CatalogAudit {
	const pricingSet = new Set(input.pricingIds);
	return {
		apiCount: input.apiIds.size,
		docsRows: input.docsRows,
		matchedRows: input.docsRows - input.unmatchedDocsRows.length,
		unmatchedDocsRows: input.unmatchedDocsRows,
		pricedButUnlisted: input.pricingIds.filter((id) => !input.officialModelIds.has(id)),
		listedButUnpriced: input.usageIds.filter((id) => !pricingSet.has(id)),
		apiNotListed: [...input.apiIds].filter((id) => !input.matchedGoIds.has(id)),
		officialModelIds: [...input.officialModelIds],
		// Filled in at READ time by `withModelsDevDrift` — never here. This audit
		// is cached inside `GoDocsData` for 24h, while models.dev's Go roster
		// changes daily, so baking the ids in would serve a stale snapshot.
		modelsDevOnly: [],
		modelsDevMissing: []
	};
}

/**
 * Add the models.dev↔docs drift rows to an audit.
 *
 * Applied at READ time, not baked into the cached docs payload: the docs
 * payload is cached for 24h, while models.dev's Go roster changes daily.
 *
 * `modelsDevIds` is the `opencode-go` provider block — the set of ids
 * models.dev publishes FOR GO. A model in `modelsDevOnly` is a retirement
 * candidate (models.dev still tracks it, the docs dropped it), which pairs
 * with the lifecycle ledger's `killed` status.
 */
export function withModelsDevDrift(audit: CatalogAudit, modelsDevIds: Set<string>): CatalogAudit {
	return {
		...audit,
		modelsDevOnly: [...modelsDevIds].filter((id) => !audit.officialModelIds.includes(id)),
		modelsDevMissing: audit.officialModelIds.filter((id) => !modelsDevIds.has(id))
	};
}

/**
 * Emit the reconciliation report. Unmatched docs rows and priced-but-unlisted
 * models mean the catalog SILENTLY LOST models (the Claude Haiku 5.5 failure),
 * so they log at error level — the whole point is that they are impossible to
 * miss. Skipped when the API list is unknown (everything would look unmatched).
 */
function logCatalogAudit(audit: CatalogAudit, apiKnown: boolean): void {
	if (!apiKnown) return;
	if (audit.unmatchedDocsRows.length > 0) {
		console.error(
			`[go-docs] ⚠️ ${audit.unmatchedDocsRows.length} docs row(s) matched NO Go model ID — missing from the catalog: ` +
				audit.unmatchedDocsRows.map((r) => `${r.name} (${r.table})`).join(', ')
		);
	}
	if (audit.pricedButUnlisted.length > 0) {
		console.error(
			`[go-docs] ⚠️ priced in docs but absent from the usage table, so DROPPED from catalog: ${audit.pricedButUnlisted.join(', ')}`
		);
	}
	if (audit.listedButUnpriced.length > 0) {
		console.warn(
			`[go-docs] no scraped price for catalog models: ${audit.listedButUnpriced.join(', ')}`
		);
	}
	// models.dev drift is NOT logged here: the rows are filled in at read time
	// (see `withModelsDevDrift`), so this cached audit always carries empty
	// arrays and logging them would report a permanent false all-clear.
}
/**
 * Extract text content from a table cell, preferring <strong> text when present.
 *
 * Handles promotional markup like:
 *   <del>6,500</del><br><strong>26,000</strong>
 *
 * Without this, td.text concatenates into "6,50026,000" → 65,002,600.
 * Preferring <strong> gives the intended current value "26,000".
 */
function cellText(td: NodeHtmlElement): string {
	const strong = td.querySelector('strong, b');
	if (strong) return strong.text.trim();
	return td.text.trim();
}
const CONSOLE_PLANS = [
	['go', 'go'],
	['plus', 'go-plus']
] as const;

/** Raw per-plan limits from the Console table, before the docs↔API audit. */
export interface ParsedConsoleUsage {
	usageLimits: Record<PlanTier, Record<string, UsageLimits>>;
	officialModelIds: Set<string>;
	matchedGoIds: Set<string>;
	unmatchedDocsRows: { name: string; table: 'usage' }[];
	docsRows: number;
}

/** `data-model` is the API id on the live page; display names can collide. */
function consoleRowIdentity(
	row: NodeHtmlElement,
	nameMap: Map<string, string>
): { id: string | null; name: string } {
	const dataModel = row.getAttribute('data-model')?.trim() ?? '';
	const name = row.querySelector('th')?.text.trim() || dataModel;
	const mapped = dataModel ? nameMap.get(normalizeName(dataModel)) || dataModel : null;
	return { id: mapped || matchDisplayName(name, nameMap), name };
}

/** One tier's value from a combined cell, never the emphasized neighbour. */
function consoleAllowance(cell: NodeHtmlElement, plan: string): UsageLimits | null {
	const value = cell.querySelector(`[data-plan="${plan}"]`)?.text.trim() ?? '';
	if (!value) return null;
	const limits = parseUsageLimitsRow(['Model', value, '', '']);
	return limits ? deriveMissingWindows(limits) : null;
}

/**
 * Parse the Console's combined limits table: one row per model, with the Go
 * and Go Plus values tagged by `data-plan` in the SAME cell. The emphasized
 * number is NOT authoritative — it can be the Go Plus value (the old docs made
 * a promotional Plus number bold), which is how the $10 Go windows ended up
 * reading as Go Plus. Never infer the tier from table order here.
 */
export function parseConsoleUsageLimits(
	root: NodeHtmlElement,
	nameMap: Map<string, string>
): ParsedConsoleUsage {
	const usageLimits: Record<PlanTier, Record<string, UsageLimits>> = {
		go: {},
		plus: {}
	};
	const officialModelIds = new Set<string>();
	const matchedGoIds = new Set<string>();
	const unmatchedDocsRows: { name: string; table: 'usage' }[] = [];
	let docsRows = 0;

	for (const row of root.querySelectorAll('tr[data-model]')) {
		const cell = row.querySelector('td[data-allowance-type="requests"]');
		if (!cell) continue;
		docsRows++;

		const { id: goId, name } = consoleRowIdentity(row, nameMap);
		if (!goId) {
			unmatchedDocsRows.push({ name, table: 'usage' });
			continue;
		}
		matchedGoIds.add(goId);
		officialModelIds.add(goId);

		for (const [tier, plan] of CONSOLE_PLANS) {
			const limits = consoleAllowance(cell, plan);
			if (limits) usageLimits[tier][goId] = limits;
		}
	}

	return {
		usageLimits,
		officialModelIds,
		matchedGoIds,
		unmatchedDocsRows,
		docsRows
	};
}

/** Raw collections from the docs tables, before the docs↔API audit is built. */
export interface ParsedGoDocsTables {
	pricing: Record<string, ModelPricing>;
	usageLimits: Record<PlanTier, Record<string, UsageLimits>>;
	officialModelIds: Set<string>;
	matchedGoIds: Set<string>;
	unmatchedDocsRows: { name: string; table: 'pricing' | 'usage' }[];
	docsRows: number;
}

/**
 * Parse the docs HTML (pure — no network, no cache):
 *   - pricing tables (Model | Input | Output | Cached Read | Cached Write | Monthly limit),
 *     one per plan (Go first, then Go Plus)
 *   - legacy usage tables (Model | requests/5h | requests/week | requests/month), one per
 *     plan in the SAME order. The live docs no longer publish these; the Console's
 *     combined table is parsed by `parseConsoleUsageLimits` and takes precedence.
 *
 * A model can occupy SEVERAL pricing rows: context tiers ("(≤ 100K tokens)" then
 * "(> 100K tokens)") and DeepSeek's time tiers ("(Off-Peak)" then "(Peak)") all
 * normalize to the same Go id. Only the FIRST row is kept, because OpenCode lists
 * the base tier first — otherwise the last row wins with the long-context / peak
 * surcharge and the model reads up to 5x too expensive.
 */
interface DocsTableShape {
	isUsageTable: boolean;
	isPricingTable: boolean;
	modelIdIndex: number;
	minCells: number;
}

/** Classify a docs table by its headers; newer tables add a "Model ID" column. */
function classifyDocsTable(headers: string[]): DocsTableShape {
	const hasModel = headers.includes('model');
	const modelIdIndex = headers.findIndex((h) => h.includes('model id'));
	return {
		modelIdIndex,
		// Embedding tables publish only Model, Model ID and Input (3 cells).
		minCells: modelIdIndex >= 0 ? 2 : 4,
		isUsageTable:
			hasModel &&
			headers.some((h) => h.includes('requests per')) &&
			headers.some((h) => h.includes('5 hour') || h.includes('week')),
		isPricingTable:
			hasModel &&
			headers.includes('input') &&
			headers.includes('output') &&
			headers.some((h) => h.includes('cached read'))
	};
}

/** Drop the "Model ID" column so prices land on parsePricingRow's indexes. */
function docsPriceCells(cells: string[], modelIdIndex: number): string[] {
	return modelIdIndex > 0 ? cells.filter((_, i) => i !== modelIdIndex) : cells;
}

export function parseGoDocsTables(
	root: NodeHtmlElement,
	nameMap: Map<string, string>
): ParsedGoDocsTables {
	const pricing: Record<string, ModelPricing> = {};
	const usageLimits: Record<PlanTier, Record<string, UsageLimits>> = {
		go: {},
		plus: {}
	};
	const officialModelIds = new Set<string>();
	// The pricing tables come first (one per plan), then the usage tables in the
	// SAME order — so the Nth usage table belongs to the Nth plan. Index 0 is the
	// $10 Go plan, 1 is Go Plus.
	let usageTableIndex = 0;

	// Reconciliation tracking — names every docs↔API mismatch so a mapping
	// failure can never silently shrink the catalog (see CatalogAudit).
	const matchedGoIds = new Set<string>();
	const unmatchedDocsRows: { name: string; table: 'pricing' | 'usage' }[] = [];
	let docsRows = 0;

	for (const table of root.querySelectorAll('table')) {
		const headers = table
			.querySelectorAll('thead th, tr:first-child td, tr:first-child th')
			.map((th) => th.text.trim().toLowerCase());

		const { isUsageTable, isPricingTable, modelIdIndex, minCells } = classifyDocsTable(headers);
		// A table with only a "Model ID" column still publishes official models
		// (decision/embedding models with no request windows).
		if (!isUsageTable && !isPricingTable && modelIdIndex < 0) continue;

		const tier: PlanTier = isUsageTable ? (usageTableIndex++ === 0 ? 'go' : 'plus') : 'go';

		const rows = table.querySelectorAll('tbody tr, tr');
		for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
			const row = rows[rowIdx];
			// Skip the first row if it contains headers
			if (rowIdx === 0 && row.querySelectorAll('th').length > 0) continue;

			const cells = row.querySelectorAll('td').map((td) => cellText(td));
			if (cells.length < minCells) continue;

			docsRows++;
			const docsName = cells[0];
			const goId = matchDisplayName(docsName, nameMap);
			if (!goId) {
				unmatchedDocsRows.push({
					name: docsName,
					table: isUsageTable ? 'usage' : 'pricing'
				});
				continue;
			}
			matchedGoIds.add(goId);
			officialModelIds.add(goId);

			if (isPricingTable) {
				// A tiered model repeats its row — context tiers ("(≤ 100K tokens)"
				// then "(> 100K tokens)") and DeepSeek's time tiers ("(Off-Peak)"
				// then "(Peak)") — and every row normalizes to the SAME Go id.
				// Keep the FIRST: OpenCode lists the base tier first, so letting a
				// later row win would publish the long-context / peak surcharge
				// (Claude Haiku 5.5 read 5x too expensive).
				if (!pricing[goId]) {
					const row = parsePricingRow(docsPriceCells(cells, modelIdIndex));
					if (row) pricing[goId] = row;
				}
			} else if (isUsageTable) {
				const limits = parseUsageLimitsRow(cells);
				if (limits) usageLimits[tier][goId] = limits;
			}
		}
	}

	return {
		pricing,
		usageLimits,
		officialModelIds,
		matchedGoIds,
		unmatchedDocsRows,
		docsRows
	};
}

/** Fetch an HTML page; a failed limit source must never blank the cached catalog. */
async function fetchHtml(url: string, label: string): Promise<string | null> {
	try {
		const res = await fetch(url);
		if (!res.ok) {
			console.error(`[${label}] returned ${res.status}: ${res.statusText}`);
			return null;
		}
		return await res.text();
	} catch (e) {
		console.error(`[${label}] fetch failed:`, e);
		return null;
	}
}

/**
 * Fetch combined Go docs data (pricing + usage limits) from the docs and
 * Console pages (cached). Returns cached data instantly; refreshes in
 * background if stale.
 */
async function refreshGoDocsData(): Promise<GoDocsData> {
	const [docsHtml, consoleHtml] = await Promise.all([
		fetchHtml(GO_DOCS_URL, 'go-docs'),
		fetchHtml(GO_CONSOLE_URL, 'go-console')
	]);
	if (docsHtml === null) return emptyGoDocsData();

	// Build name map once before the row loop — not per row
	const nameMap = await buildNameToIdMap();
	const parsedDocs = parseGoDocsTables(parse(docsHtml), nameMap);
	const { pricing } = parsedDocs;
	let { usageLimits, officialModelIds, matchedGoIds, unmatchedDocsRows, docsRows } = parsedDocs;

	// The Console is authoritative for the request windows. One row carries both
	// tiers, so its tagged values replace any legacy docs table instead of being
	// appended to it — otherwise a stale table could overwrite the Go numbers.
	if (consoleHtml !== null) {
		const consoleUsage = parseConsoleUsageLimits(parse(consoleHtml), nameMap);
		if (Object.keys(consoleUsage.usageLimits.go).length > 0) {
			usageLimits = consoleUsage.usageLimits;
			// The Console omits decision/embedding models, which the docs still
			// publish. Keep the docs ids so those models stay in the catalog.
			officialModelIds = new Set([...officialModelIds, ...consoleUsage.officialModelIds]);
			matchedGoIds = new Set([...matchedGoIds, ...consoleUsage.matchedGoIds]);
			unmatchedDocsRows = [...unmatchedDocsRows, ...consoleUsage.unmatchedDocsRows];
			docsRows += consoleUsage.docsRows;
		} else {
			console.warn('[go-console] no per-plan limits parsed — page format may have changed');
		}
	}

	const pKeys = Object.keys(pricing);
	// Union of both plans' keys — a model missing from one tier's table is still
	// cataloged (it just won't offer that tier's limits).
	const uKeys = [...new Set([...Object.keys(usageLimits.go), ...Object.keys(usageLimits.plus)])];
	if (pKeys.length > 0) {
		console.log(`[go-docs] scraped pricing for ${pKeys.length} models: ${pKeys.join(', ')}`);
	} else {
		console.warn('[go-docs] no pricing rows parsed — page format may have changed');
	}
	if (uKeys.length > 0) {
		console.log(`[go-docs] scraped usage limits for ${uKeys.length} models: ${uKeys.join(', ')}`);
	} else {
		console.warn('[go-docs] no usage-limit rows parsed — page format may have changed');
	}

	const audit = buildCatalogAudit({
		apiIds: new Set(nameMap.values()),
		docsRows,
		unmatchedDocsRows,
		matchedGoIds,
		pricingIds: pKeys,
		usageIds: uKeys,
		officialModelIds
	});
	logCatalogAudit(audit, nameMap.size > 0);

	console.log(
		`[go-docs] official model list: ${officialModelIds.size} models: ${[...officialModelIds].join(', ')}`
	);

	const data: GoDocsData = { pricing, usageLimits, officialModelIds, audit };
	cacheSet(CACHE_KEY, data, GO_DOCS_PRICING_TTL);
	return data;
}
