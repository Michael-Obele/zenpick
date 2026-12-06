<script lang="ts">
	import type { CompareModel } from '$lib/compare-model';
	import type { ModelBenchmarks, ScenarioScores } from '$lib/types/models';
	import { PLAN_LABEL } from '$lib/catalog';
	import { planModelEconomics } from '$lib/stack/allowance';
	import { DEFAULT_WORKLOAD } from '$lib/stack/logic';
	import { burnLabel } from '$lib/burn';
	import { quotaFor, burnFor } from '$lib/plan';
	import { plan } from '$lib/stores/plan.svelte';
	import BurnBadge from './BurnBadge.svelte';
	import CompareRow from './CompareRow.svelte';
	import CapabilityBadges from './CapabilityBadges.svelte';
	import EstimateBadge from './EstimateBadge.svelte';
	import GamefeelCompareRows from './GamefeelCompareRows.svelte';
	import PublishedBenchmarks from './PublishedBenchmarks.svelte';
	import SharedScoreRows from './SharedScoreRows.svelte';
	import {
		X,
		ChevronLeft,
		ChevronRight,
		Scale,
		Crown,
		Check,
		Minus,
		ExternalLink,
		Replace,
		Trophy,
		Wallet,
		LockKeyhole
	} from '@lucide/svelte';
	import { llmStatsModelUrl } from '$lib/utils/llm-stats-url';
	import Badge from '$lib/components/ui/badge/badge.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { benchmarkToPercent, benchmarkSourceNote } from '$lib/compare-defaults';
	import { recommendModel, REFERENCE_TOKENS, REFERENCE_CACHED_PCT } from '$lib/recommendation';
	import type { RecommendationScenario } from '$lib/recommendation';
	import type { CanonicalBenchmarkRow } from '$lib/server/models';
	import { tieRound, formatCompact } from '$lib/utils';

	/** Catalog-wide anchor roles for model columns (from compare smart defaults). */
	type AnchorRole = 'quality' | 'value';

	const ANCHOR_META: Record<AnchorRole, { label: string; icon: typeof Trophy }> = {
		quality: { label: 'Top quality', icon: Trophy },
		value: { label: 'Best value', icon: Wallet }
	};

	interface Props {
		models: CompareModel[];
		onRemove?: (key: string) => void;
		/**
		 * Nudge a column one slot earlier (`-1`) or later (`+1`). Column order is
		 * meaningful — it is the comparison order — so the header carries the same
		 * reorder controls as the picker above it. Omit to render a fixed order.
		 */
		onMove?: (key: string, delta: number) => void;
		/** Compare key → anchor role, used to render a data-derived chip in the column header. */
		anchors?: Record<string, AnchorRole>;
		/**
		 * Optional task focus ("scenario crown"): crowns the best model of the
		 * comparison for this task using the recommendation funnel's blend of
		 * fit, capacity, and quality at the reference workload. Empty means
		 * the plain benchmark verdict. Only Go rows carry scenario fit, so the
		 * page leaves this empty for a mixed or static-plan comparison.
		 */
		scenario?: RecommendationScenario | '';
		/**
		 * Canonical (models.dev) benchmark rows for the selected models. Listed
		 * per model as their own published results, never as a head-to-head: the
		 * same benchmark name can carry a different version or metric.
		 */
		canonical?: CanonicalBenchmarkRow[];
	}

	let { models, onRemove, onMove, anchors = {}, scenario = '', canonical = [] }: Props = $props();

	/**
	 * Header controls ride the design system's ghost icon button (`icon-xs` is
	 * 24px, clearing the minimum target size in WCAG SC 2.5.8). The one
	 * deliberate override: these cells are `bg-muted/40`, so ghost's default
	 * `hover:bg-muted` barely reads — hover to `bg-background` instead.
	 */
	const headerBtn = 'text-muted-foreground hover:bg-background dark:hover:bg-background';

	/**
	 * End-of-row arrows are `aria-disabled`, not natively `disabled`: a button
	 * that disables itself under the user's own press drops focus to `<body>`,
	 * stranding keyboard users mid-reorder. The caller clamps, so a press at the
	 * boundary is a no-op either way.
	 */
	const headerMoveBtn = `${headerBtn} aria-disabled:pointer-events-none aria-disabled:opacity-40`;

	/**
	 * One template drives both grids. The lengths are CSS custom properties so a
	 * media query can narrow the label column on small screens without forking the
	 * template — header and body can never drift out of alignment, and the header
	 * (which lives outside the scroll container) reuses the identical string.
	 */
	const cols = $derived(`var(--cmp-label) repeat(${models.length}, minmax(var(--cmp-col), 1fr))`);

	/**
	 * Sum of the track minimums — the narrowest the grid box may become. Below it
	 * the tracks overflow a box too small to contain them, which breaks the pinned
	 * label column (see the card comment at the bottom of this file). Derived from
	 * the same custom properties as `cols`, so a breakpoint change moves both.
	 */
	const boxWidth = $derived(`calc(var(--cmp-label) + ${models.length} * var(--cmp-col))`);

	/** Anchor role for this column, accepting both canonical and legacy compare keys. */
	function anchorOf(m: CompareModel): AnchorRole | undefined {
		return anchors[m.key] ?? anchors[`${m.plan}:${m.id}`];
	}

	/** Request count for the selected plan tier; null when this is not a Go row. */
	function reqValue(
		m: CompareModel,
		key: 'requestsPer5h' | 'requestsPerWeek' | 'requestsPerMonth'
	): number | null {
		if (!m.go) return null;
		const q = quotaFor(m.go, plan.tier);
		return q.unlimited ? Infinity : q[key];
	}

	/** Burn speed (higher = burns faster) for the selected plan tier; null for plan rows. */
	function burnValue(m: CompareModel): number | null {
		if (!m.go) return null;
		const score = burnFor(m.go, plan.tier).score;
		return score == null ? null : 100 - score;
	}

	/** Plan-level economics every plan can answer, not just Go's published windows. */
	function economicsFor(m: CompareModel) {
		return planModelEconomics(m, m.includedUsd ?? null, DEFAULT_WORKLOAD);
	}

	/**
	 * Go's monthly figure is scaled from the published 5h window when no published
	 * monthly count exists; static plans still estimate from the included budget.
	 */
	function monthlyRequests(m: CompareModel): number | null {
		if (m.go) {
			const q = quotaFor(m.go, plan.tier);
			return q.unlimited ? Infinity : q.requestsPerMonth;
		}
		return economicsFor(m).includedRequests;
	}

	/** Numeric rank for the best-cell highlight: free < slow < medium < fast. */
	function burnRank(m: CompareModel): number | null {
		const rate = economicsFor(m).burnRate;
		if (rate == null) return null;
		return { free: 0, slow: 1, medium: 2, fast: 3 }[rate];
	}

	function fmtPrice(n: number | null): string {
		return n == null ? '—' : `$${n.toFixed(2)}`;
	}
	function fmtTokens(n: number | null): string {
		if (!n) return '—';
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
		if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
		return `${n}`;
	}

	// ─── Verdict ────────────────────────────────────────────────────────────
	const benchKeys: (keyof ModelBenchmarks)[] = ['coding', 'reasoning', 'math', 'sweBenchVerified'];
	/** Tie precision per benchmark: sweBenchVerified is stored 0–1 (SciCode
	 *  fraction), so 3 decimals there ≈ 1 display decimal on the 0–100 scale. */
	const benchTieDecimals: Partial<Record<keyof ModelBenchmarks, number>> = {
		sweBenchVerified: 3
	};

	let verdict = $derived(buildVerdict(models));

	/** Wins per column across the benchmark categories (draws count for nobody). */
	function countBenchWins(ms: CompareModel[]): Record<string, number> {
		const wins: Record<string, number> = {};
		ms.forEach((m) => (wins[m.key] = 0));
		for (const k of benchKeys) {
			const decimals = benchTieDecimals[k] ?? 1;
			const nums = ms
				.map((m) => ({ key: m.key, v: m.benchmarks[k] as number | null }))
				.filter((x) => x.v != null)
				.map((x) => ({ key: x.key, v: tieRound(x.v as number, decimals) }));
			if (!nums.length) continue;
			const max = Math.max(...nums.map((x) => x.v));
			const leaders = nums.filter((x) => x.v === max);
			// Draws count for nobody.
			if (leaders.length === 1) wins[leaders[0].key]++;
		}
		return wins;
	}

	/** "X leads on N of 4…" — names every leader when the verdict is a draw. */
	function leaderSentence(ms: CompareModel[], wins: Record<string, number>): string {
		const ranked = [...ms].sort(
			(a, b) => wins[b.key] - wins[a.key] || a.name.localeCompare(b.name)
		);
		const maxWins = wins[ranked[0].key];
		const leaders = ranked.filter((m) => wins[m.key] === maxWins);
		if (leaders.length === 1) {
			return `${leaders[0].name} leads on ${maxWins} of ${benchKeys.length} benchmark categories.`;
		}
		if (maxWins === 0) {
			return `No clear leader across the ${benchKeys.length} benchmark categories — every category is tied.`;
		}
		return `${leaders.map((m) => m.name).join(' and ')} are tied, leading on ${maxWins} of ${benchKeys.length} benchmark categories.`;
	}

	/** Cheapest on input pricing, acknowledging price ties instead of breaking them. */
	function priceSentence(ms: CompareModel[]): string | null {
		const priced = ms.filter((m) => m.pricing.inputPricePerM != null);
		if (!priced.length) return null;
		const cheapestPrice = Math.min(...priced.map((m) => m.pricing.inputPricePerM as number));
		const cheapest = priced.filter(
			(m) => tieRound(m.pricing.inputPricePerM as number, 2) === tieRound(cheapestPrice, 2)
		);
		const who =
			cheapest.length > 1
				? `${cheapest.map((m) => m.name).join(' and ')} are tied cheapest on input pricing`
				: `${cheapest[0].name} is cheapest on input pricing`;
		return `${who} (${fmtPrice(cheapestPrice)}/1M).`;
	}

	/** Largest context window, acknowledging size ties instead of breaking them. */
	function contextSentence(ms: CompareModel[]): string | null {
		const withCtx = ms.filter((m) => m.contextWindow);
		if (!withCtx.length) return null;
		const largestCtx = Math.max(...withCtx.map((m) => m.contextWindow as number));
		const largest = withCtx.filter(
			(m) => tieRound(m.contextWindow as number, 0) === tieRound(largestCtx, 0)
		);
		const who =
			largest.length > 1
				? `${largest.map((m) => m.name).join(' and ')} are tied for the largest context window`
				: `${largest[0].name} offers the largest context window`;
		return `${who} (${fmtTokens(largestCtx)} tokens).`;
	}

	function buildVerdict(ms: CompareModel[]): string {
		if (ms.length < 2) return '';
		const wins = countBenchWins(ms);
		return [leaderSentence(ms, wins), priceSentence(ms), contextSentence(ms)]
			.filter((s): s is string => s != null)
			.join(' ');
	}

	// ─── Scenario crown ───────────────────────────────────────────────────
	// When a task focus is active, the verdict row crowns the best model of
	// the comparison using the same blend as the homepage funnel (45% fit,
	// 30% capacity, 25% quality at the reference workload). Only Go rows carry
	// the fit/capacity inputs, so a mixed or plan-only selection has no crown.
	let goModels = $derived(models.flatMap((m) => (m.go ? [m.go] : [])));
	/** Whether any column has Go-only facts (burn, quota, scenario fit, replaces). */
	let hasGo = $derived(goModels.length > 0);
	let crown = $derived(
		scenario !== '' && goModels.length === models.length
			? recommendModel(goModels, {
					tokens: REFERENCE_TOKENS,
					cachedPct: REFERENCE_CACHED_PCT,
					scenario,
					plan: plan.tier
				})
			: null
	);

	let crownWinnerId = $derived(crown?.winner.model.id);

	function scenarioLabelOf(key: RecommendationScenario): string {
		return scenarioKeys.find(([k]) => k === key)?.[1] ?? key;
	}

	let scenarioVerdict = $derived.by(() => {
		if (!scenario || !crown) return '';
		const winner = crown.winner;
		const runnerUp = crown.top[1]?.model;
		const label = scenarioLabelOf(scenario);
		const base = `${winner.model.name} is crowned best for ${label} — the strongest blend of fit, capacity, and quality among these models (blend ${winner.score}).`;
		return runnerUp ? `${base} Runner-up: ${runnerUp.name}.` : base;
	});

	// ─── Scenario fit rows ─────────────────────────────────────────────────
	const scenarioKeys: [keyof ScenarioScores, string][] = [
		['coding', 'Coding'],
		['agentic', 'Agentic'],
		['brainstorming', 'Brainstorm'],
		['budget', 'Budget'],
		['frontend', 'Frontend']
	];

	// ─── Open weights helper ───────────────────────────────────────────────
	let openYes = $derived(models.map((m) => m.openWeight === true));

	// ─── Horizontal scroll mirroring ───────────────────────────────────────
	// The model header cannot live inside the horizontal scroll container and
	// still pin vertically: `overflow-x: auto` computes `overflow-y` to `auto`,
	// so that element is already a scroll container on both axes, and a
	// content-height box never scrolls vertically — `sticky top` had no
	// scrollport and silently did nothing. The header therefore sits in its own
	// strip above the scroller and mirrors `scrollLeft` by translation instead.
	let scrollLeft = $state(0);
	let canScrollRight = $state(false);

	function handleScroll(e: Event & { currentTarget: HTMLElement }) {
		const el = e.currentTarget;
		scrollLeft = el.scrollLeft;
		canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
	}
</script>

<!-- Card ───────────────────────────────────────────────────────────────────
     The header strip and the body share one grid template (`cols`), so the two
     can never drift out of alignment: the strip translates by -scrollLeft and
     the body's pinned label column counter-translates by +scrollLeft. Both use
     `overflow-x` scrolling only — the page keeps scrolling vertically, so
     desktop behaviour is unchanged.

     `boxWidth` is load-bearing rather than cosmetic. A grid item's containing
     block is its grid AREA, so with the default `width: auto` the box stays at
     the container width while its tracks overflow far past it: a `sticky left-0`
     label cell then has an area ending at the container edge and drifts off
     with the scroll instead of pinning. The box has to be at least as wide as
     the tracks. `width: 100%` + `min-width: <track sum>` does exactly that and
     nothing more — `w-max` would NOT do, because the verdict row spans every
     column, so its long sentence inflates max-content and blew a 2-model
     desktop table out to ~1878px, desynchronising it from the header track. -->
<div class="compare-grid-cols relative rounded-xl border border-border bg-card">
	<!-- Sticky model header. `top-0` because the site navbar is no longer
	     pinned, so nothing else competes for the top edge; z-30 keeps it under
	     the navbar's z-40 on the rare overlap. Opaque by necessity: body rows
	     scroll vertically underneath it. -->
	<div
		class="sticky top-0 z-30 overflow-hidden rounded-t-xl border-b border-border bg-compare-pin-head"
	>
		<div
			class="grid w-full"
			style="grid-template-columns: {cols}; width: 100%; min-width: {boxWidth}; transform: translateX({-scrollLeft}px);"
		>
			<!-- Corner cell — counter-translated so "Model" stays put while the
				     model cells slide beneath it. -->
			<div
				class="z-10 border-r border-border bg-muted px-2 py-2.5 text-xs font-semibold text-muted-foreground sm:px-3 sm:py-3 sm:text-sm"
				style="transform: translateX({scrollLeft}px);"
			>
				Model
			</div>
			{#each models as m, i (m.key)}
				{@const anchor = anchorOf(m)}
				<div
					class={[
						'border-l border-border px-2 py-2.5 sm:px-3 sm:py-3',
						m.go?.id === crownWinnerId && 'ring-1 ring-amber-500/40 ring-inset'
					]}
				>
					{#if onMove || onRemove}
						<div class="-mt-1 mb-0.5 flex items-center justify-end gap-0.5">
							{#if onMove}
								<Button
									variant="ghost"
									size="icon-xs"
									class={headerMoveBtn}
									onclick={() => onMove(m.key, -1)}
									aria-disabled={i === 0}
									aria-label={`Move ${m.name} (${PLAN_LABEL[m.plan]}) one column left`}
									title="Move left"
								>
									<ChevronLeft class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									class={headerMoveBtn}
									onclick={() => onMove(m.key, 1)}
									aria-disabled={i === models.length - 1}
									aria-label={`Move ${m.name} (${PLAN_LABEL[m.plan]}) one column right`}
									title="Move right"
								>
									<ChevronRight class="size-3.5" />
								</Button>
							{/if}
							{#if onRemove}
								<Button
									variant="ghost"
									size="icon-xs"
									class={headerBtn}
									onclick={() => onRemove(m.key)}
									aria-label={`Remove ${m.name} (${PLAN_LABEL[m.plan]}) from comparison`}
								>
									<X class="size-3.5" />
								</Button>
							{/if}
						</div>
					{/if}
					<div class="text-sm font-semibold text-foreground">{m.name}</div>
					<div class="text-xs text-muted-foreground">{m.provider}</div>
					<div class="mt-1.5">
						<Badge variant="outline">{PLAN_LABEL[m.plan]}</Badge>
					</div>
					{#if anchor}
						{@const a = ANCHOR_META[anchor]}
						{@const Icon = a.icon}
						<Badge
							variant="outline"
							class="mt-1.5 border-primary/30 bg-primary/10 text-primary-strong dark:border-primary-strong/30 dark:bg-primary/20 dark:text-primary-strong"
						>
							<Icon class="size-3" />
							{a.label}
						</Badge>
					{/if}
					{#if scenario && m.go}
						{#if crownWinnerId === m.go.id}
							<Badge
								variant="outline"
								class="mt-1.5 border-amber-500/40 bg-amber-500/10 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/10 dark:text-amber-100"
							>
								<Crown class="size-3" />
								Best for {scenarioLabelOf(scenario)}
							</Badge>
						{:else}
							<span class="mt-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
								Fit
								<span class="font-semibold text-foreground">{m.go.scenarioScores[scenario]}</span>
							</span>
						{/if}
					{/if}
					{#if m.go}
						<div class="mt-2">
							<BurnBadge burnDetails={burnFor(m.go, plan.tier)} />
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</div>

	<!-- Right-edge affordance: only while there is more table to the right, so a
	     first-time mobile viewer knows the table scrolls sideways. -->
	{#if canScrollRight}
		<div
			class="pointer-events-none absolute inset-y-0 right-0 z-20 w-6 bg-linear-to-l from-card to-transparent"
			aria-hidden="true"
		></div>
	{/if}

	<!-- Body. Horizontal scroll only — vertical scroll stays with the page so the
	     sticky header above has a real scrollport to pin against. `snap-proximity`
	     settles each model column clear of the pinned label column rather than
	     stopping mid-model. -->
	<div
		class="snap-x snap-proximity [scrollbar-width:thin] overflow-x-auto overscroll-x-contain rounded-b-xl"
		style="scroll-padding-left: var(--cmp-label);"
		onscroll={handleScroll}
	>
		<div
			class="grid w-full"
			style="grid-template-columns: {cols}; width: 100%; min-width: {boxWidth};"
		>
			<!-- Verdict -->
			<div
				class="sticky left-0 z-10 flex items-center gap-2 border-t border-border bg-muted px-2 py-3 text-sm font-medium text-muted-foreground sm:px-3"
			>
				{#if scenario}
					<Crown class="size-4 text-amber-800 dark:text-amber-300" />
					Crown
				{:else}
					<Scale class="size-4 text-primary dark:text-primary-strong" />
					Verdict
				{/if}
			</div>
			<div
				class="border-t border-l border-border bg-primary/5 px-3 py-3 text-sm leading-relaxed text-foreground"
				style="grid-column: 2 / -1;"
			>
				{scenario ? scenarioVerdict : verdict}
			</div>

			<!-- Capabilities — leads the comparison the same way it leads the
		     drawer: you pick a model by what it can do, then by what it costs.
		     Both rows share one snippet, so the label/cell geometry can only
		     be defined once. -->
			{#snippet capabilityRow(label: string, hint: string, kind: 'input' | 'features')}
				<div
					class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
					title={hint}
				>
					{label}
				</div>
				{#each models as m (m.key)}
					<div class="border-t border-l border-border/60 px-3 py-2.5">
						{#if m.capabilities}
							<CapabilityBadges capabilities={m.capabilities} {kind} />
						{:else}
							<span class="text-xs text-muted-foreground/40">—</span>
						{/if}
					</div>
				{/each}
			{/snippet}

			{@render capabilityRow('Accepts', 'Media types this model accepts as input', 'input')}
			{@render capabilityRow(
				'Supports',
				'Tool calling, structured output and reasoning support',
				'features'
			)}

			<!-- Benchmarks -->
			<CompareRow label="Coding" {models} getValue={(m) => m.benchmarks.coding} hint="0-100">
				{#snippet format(value, isBest, m)}
					{@const pct = value == null ? 0 : Math.min(100, value)}
					{@const note = benchmarkSourceNote(m.benchmarks._meta?.coding)}
					<div class="flex items-center gap-2">
						<div class="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
							<div class="h-full rounded-full bg-violet-500" style="width: {pct}%"></div>
						</div>
						<span
							class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
							>{value == null ? '—' : value.toFixed(1)}</span
						>
						{#if m.benchmarks._meta?.coding?.estimate}
							<EstimateBadge />
						{/if}
						{#if note}
							<span class="text-[10px] text-muted-foreground/70" title="Derived from {note}">
								via {note}
							</span>
						{/if}
					</div>
				{/snippet}
			</CompareRow>

			<CompareRow label="Reasoning" {models} getValue={(m) => m.benchmarks.reasoning} hint="0-100">
				{#snippet format(value, isBest)}
					<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
						>{value == null ? '—' : value.toFixed(1)}</span
					>
				{/snippet}
			</CompareRow>

			<CompareRow label="Math" {models} getValue={(m) => m.benchmarks.math} hint="0-100">
				{#snippet format(value, isBest, m)}
					{@const note = benchmarkSourceNote(m.benchmarks._meta?.math)}
					<span class="inline-flex items-center gap-1.5">
						<span
							class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
							>{value == null ? '—' : value.toFixed(1)}</span
						>
						{#if note}
							<span class="text-[10px] text-muted-foreground/70" title="Derived from {note}">
								via {note}
							</span>
						{/if}
					</span>
				{/snippet}
			</CompareRow>

			<CompareRow
				label="SciCode"
				{models}
				getValue={(m) => benchmarkToPercent(m.benchmarks.sweBenchVerified, 'sweBenchVerified')}
				hint="0-100"
			>
				{#snippet format(value, isBest)}
					<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
						>{value == null ? '—' : value.toFixed(1)}</span
					>
				{/snippet}
			</CompareRow>

			<SharedScoreRows {models} />

			<GamefeelCompareRows {models} />

			<PublishedBenchmarks {models} {canonical} />

			<!-- Pricing -->
			<CompareRow
				label="Input $/1M"
				{models}
				getValue={(m) => m.pricing.inputPricePerM}
				higherIsBetter={false}
				tieDecimals={2}
			>
				{#snippet format(value, isBest)}
					<span
						class="tabular-nums {isBest
							? 'font-semibold text-emerald-800 dark:text-emerald-300'
							: 'text-foreground'}">{value === 0 ? 'Free' : fmtPrice(value)}</span
					>
				{/snippet}
			</CompareRow>

			<CompareRow
				label="Output $/1M"
				{models}
				getValue={(m) => m.pricing.outputPricePerM}
				higherIsBetter={false}
				tieDecimals={2}
			>
				{#snippet format(value, isBest)}
					<span
						class="tabular-nums {isBest
							? 'font-semibold text-emerald-800 dark:text-emerald-300'
							: 'text-foreground'}">{value === 0 ? 'Free' : fmtPrice(value)}</span
					>
				{/snippet}
			</CompareRow>

			<!-- Context & quota -->
			<CompareRow
				label="Context"
				{models}
				getValue={(m) => m.contextWindow}
				hint="tokens"
				tieDecimals={0}
			>
				{#snippet format(value, isBest)}
					<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
						>{fmtTokens(value)}</span
					>
				{/snippet}
			</CompareRow>

			<!-- Plan economics — the same questions for every plan, not just Go's
           published request windows. Cost/100 and the allowance share come from
           the plan's own marked-up pricing; Go's monthly request count is scaled
           from its published 5h window when no monthly count exists, while static
           plans estimate the count from the included budget. -->
			<CompareRow
				label="Cost / 100"
				{models}
				getValue={(m) => economicsFor(m).costPer100}
				higherIsBetter={false}
				tieDecimals={2}
				hint="reference request"
			>
				{#snippet format(value, isBest)}
					<span
						class="tabular-nums {isBest
							? 'font-semibold text-emerald-800 dark:text-emerald-300'
							: 'text-foreground'}">{value === 0 ? 'Free' : fmtPrice(value)}</span
					>
				{/snippet}
			</CompareRow>

			<CompareRow
				label="Allowance / 100"
				{models}
				getValue={(m) => economicsFor(m).budgetPer100Pct}
				higherIsBetter={false}
				tieDecimals={0}
				hint="% of included"
			>
				{#snippet format(value, isBest)}
					<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
						>{value == null ? '—' : `${Math.round(value)}%`}</span
					>
				{/snippet}
			</CompareRow>

			<CompareRow
				label="Requests / month"
				{models}
				getValue={(m) => monthlyRequests(m)}
				tieDecimals={0}
				hint="Go: 5h-based where no published count; plans: estimated"
			>
				{#snippet format(value, isBest)}
					<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
						>{value == null ? '—' : value === Infinity ? 'Unlimited' : formatCompact(value)}</span
					>
				{/snippet}
			</CompareRow>

			<CompareRow
				label="Price burn"
				{models}
				getValue={(m) => burnRank(m)}
				higherIsBetter={false}
				tieDecimals={0}
				hint="lower better"
			>
				{#snippet format(value, isBest, m)}
					{@const rate = economicsFor(m).burnRate}
					<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
						>{rate ? burnLabel(rate) : '—'}</span
					>
				{/snippet}
			</CompareRow>

			{#if hasGo}
				<CompareRow
					label="Req / 5h"
					{models}
					getValue={(m) => reqValue(m, 'requestsPer5h')}
					tieDecimals={0}
				>
					{#snippet format(value, isBest)}
						<span
							class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
							>{value == null ? '—' : value === Infinity ? 'Unlimited' : formatCompact(value)}</span
						>
					{/snippet}
				</CompareRow>

				<CompareRow
					label="Req / week"
					{models}
					getValue={(m) => reqValue(m, 'requestsPerWeek')}
					tieDecimals={0}
					hint="5h-based where no published count exists"
				>
					{#snippet format(value, isBest)}
						<span
							class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
							>{value == null ? '—' : value === Infinity ? 'Unlimited' : formatCompact(value)}</span
						>
					{/snippet}
				</CompareRow>

				<CompareRow
					label="Req / month"
					{models}
					getValue={(m) => reqValue(m, 'requestsPerMonth')}
					tieDecimals={0}
					hint="5h-based where no published count exists"
				>
					{#snippet format(value, isBest)}
						<span
							class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
							>{value == null ? '—' : value === Infinity ? 'Unlimited' : formatCompact(value)}</span
						>
					{/snippet}
				</CompareRow>

				<CompareRow
					label="Burn"
					{models}
					getValue={(m) => burnValue(m)}
					higherIsBetter={false}
					hint="lower better"
					tieDecimals={0}
				>
					{#snippet format(value, isBest)}
						<span
							class="tabular-nums {isBest
								? 'font-semibold text-emerald-800 dark:text-emerald-300'
								: 'text-foreground'}">{value == null ? '—' : value}</span
						>
					{/snippet}
				</CompareRow>
			{/if}

			{#if hasGo}
				<!-- Scenario fit -->
				<div
					class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
				>
					Scenario fit
				</div>
				{#each models as m (m.key)}
					<div class="border-t border-l border-border/60 px-3 py-2.5 text-sm">
						<div class="space-y-1">
							{#each scenarioKeys as [key, label] (key)}
								{@const active = m.go != null && key === scenario}
								<div class="flex items-center justify-between gap-2 text-xs">
									<span class={active ? 'font-semibold text-foreground' : 'text-muted-foreground'}
										>{label}</span
									>
									<span
										class={active
											? 'font-semibold text-primary dark:text-primary-strong'
											: 'text-foreground tabular-nums'}>{m.go?.scenarioScores[key] ?? '—'}</span
									>
								</div>
							{/each}
						</div>
					</div>
				{/each}
			{/if}

			<!-- Open weights -->
			<div
				class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
			>
				Open weights
			</div>
			{#each models as m, i (m.key)}
				<div
					class="border-t border-l border-border/60 px-3 py-2.5 text-sm {openYes[i]
						? 'bg-primary/5 ring-1 ring-primary/20 ring-inset'
						: ''}"
				>
					{#if m.openWeight === true}
						<span
							class="inline-flex items-center gap-1 font-medium text-emerald-800 dark:text-emerald-300"
						>
							<Check class="size-3.5" /> Yes
						</span>
					{:else if m.openWeight === false}
						<span class="inline-flex items-center gap-1 text-muted-foreground">
							<Minus class="size-3.5" /> No
						</span>
					{:else}
						<span class="text-xs text-muted-foreground/40">—</span>
					{/if}
				</div>
			{/each}

			<!-- Tags -->
			<div
				class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
			>
				Tags
			</div>
			{#each models as m (m.key)}
				<div class="border-t border-l border-border/60 px-3 py-2.5">
					<div class="flex flex-wrap gap-1">
						{#each m.tags as tag (tag.label)}
							<span
								class="inline-flex items-center gap-0.5 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"
							>
								{tag.label}
							</span>
						{/each}
						{#if m.tags.length === 0}
							<span class="text-xs text-muted-foreground/40">—</span>
						{/if}
					</div>
				</div>
			{/each}

			{#if hasGo}
				<!-- Added to Go — first models.dev publication date for the Go
				     provider. A fact, not a scored row: no best-cell highlight. -->
				<div
					class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
					title="Date OpenCode first listed this model on Go"
				>
					Added to Go
				</div>
				{#each models as m (m.key)}
					<div class="border-t border-l border-border/60 px-3 py-2.5 text-sm">
						{#if m.go?.addedToGo}
							<span class="text-foreground tabular-nums">{m.go.addedToGo}</span>
						{:else}
							<span class="text-xs text-muted-foreground/40">—</span>
						{/if}
					</div>
				{/each}
			{/if}

			{#if hasGo}
				<!-- Migration hints -->
				<div
					class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
					title="Closed-source models this open-weight model is comparable to on at least two benchmarks"
				>
					Replaces
				</div>
				{#each models as m (m.key)}
					<div class="border-t border-l border-border/60 px-3 py-2.5 text-sm">
						{#if m.go?.migrationHints.length}
							<ul class="space-y-1.5">
								{#each m.go.migrationHints as hint (hint.model)}
									<li class="flex items-start gap-1.5 text-xs">
										<Replace class="mt-0.5 size-3 shrink-0 text-muted-foreground/60" />
										<span class="leading-snug">
											<span class="font-medium text-foreground">{hint.model}</span>
											<span class="text-muted-foreground"> — {hint.reason}</span>
										</span>
									</li>
								{/each}
							</ul>
						{:else if m.go && !m.go.openWeight}
							<span class="inline-flex items-start gap-1.5 text-xs text-muted-foreground">
								<LockKeyhole class="mt-0.5 size-3 shrink-0 text-muted-foreground/60" />
								<span class="leading-snug">Closed-source — no open alternative to compare</span>
							</span>
						{:else}
							<span class="text-xs text-muted-foreground/40">—</span>
						{/if}
					</div>
				{/each}
			{/if}

			<!-- Links -->
			<div
				class="sticky left-0 z-10 border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
			>
				Sources
			</div>
			{#each models as m (m.key)}
				<div class="flex flex-wrap gap-2 border-t border-l border-border/60 px-3 py-2.5">
					{#if m.modelgrepId}
						<a
							href={'https://modelgrep.com/models/' + m.modelgrepId}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex items-center gap-1 text-xs hover:underline"
						>
							<ExternalLink class="size-3" /> modelgrep
						</a>
					{/if}
					<a
						href={llmStatsModelUrl(m)}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-1 text-xs hover:underline"
					>
						<ExternalLink class="size-3" /> llm-stats
					</a>
				</div>
			{/each}
		</div>
	</div>
</div>
