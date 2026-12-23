<script lang="ts">
	import {
		ArrowRight,
		Check,
		ChevronsUpDown,
		Clock,
		Flame,
		Gauge,
		Info,
		Layers,
		Share,
		Snowflake,
		Target,
		Thermometer,
		TriangleAlert,
		Infinity as InfinityIcon
	} from '@lucide/svelte';
	import { burnClasses, burnLabel, burnRateFromPrice, isFreePricing } from '$lib/burn';
	import { quotaFor } from '$lib/plan';
	import { plan } from '$lib/stores/plan.svelte';
	import { recommendModel, REFERENCE_TOKENS, REFERENCE_CACHED_PCT } from '$lib/recommendation';
	import { RECOMMENDATION_SCENARIO_VALUES } from '$lib/recommendation-search';
	import type { HomeSearchParamsHook } from '$lib/table-search';
	import * as Select from '$lib/components/ui/select/index.js';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import * as Command from '$lib/components/ui/command/index.js';
	import * as Card from '$lib/components/ui/card';
	import { Slider } from '$lib/components/ui/slider/index.js';
	import { Label } from './ui/label';
	import { Badge } from './ui/badge';
	import { Button } from './ui/button';
	import { cn, formatCompact } from '$lib/utils';
	import CardHideButton from '$lib/components/CardHideButton.svelte';
	import type { GoModel, ModelPricing } from '$lib/types/models';

	interface Props {
		models: GoModel[];
		/**
		 * The page's live URL params (see table-search.ts). The page owns the one
		 * `useSearchParams` instance and hands it down, so the calculator's keys and
		 * the model table's keys share one URL state instead of two hooks rewriting
		 * the query string over each other. This component only touches its own keys.
		 */
		params: HomeSearchParamsHook;
		/** Hides the card from the homepage; absent when the calculator is embedded elsewhere. */
		onHide?: () => void;
	}

	let { models, params, onHide }: Props = $props();

	const SCENARIO_LABELS: Record<string, string> = {
		coding: 'Coding',
		agentic: 'Agentic',
		brainstorming: 'Brainstorming',
		budget: 'Budget',
		frontend: 'Frontend'
	};

	const SCENARIO_OPTIONS: Array<{ value: string; label: string }> = [
		{ value: '', label: 'Any task' },
		...RECOMMENDATION_SCENARIO_VALUES.map((value) => ({
			value,
			label: SCENARIO_LABELS[value] ?? value
		}))
	];

	let tokenInput = $derived(params.tokens);
	let cachedPctValue = $derived(params.cached);
	let scenarioValue = $derived(params.scenario);

	// User-selected comparison model id, stored in the URL.
	let explicitModelId = $derived(params.model);

	// Compute the recommendation from the user's workload assumptions.
	let recommendation = $derived(
		recommendModel(models, {
			tokens: tokenInput,
			cachedPct: cachedPctValue,
			scenario: scenarioValue || undefined,
			plan: plan.tier
		})
	);

	// Active model: explicit selection wins, otherwise fall back to the recommendation.
	let selectedModel = $derived.by(() => {
		if (explicitModelId) {
			const explicit = models.find((m) => m.id === explicitModelId);
			if (explicit) return explicit;
		}
		return recommendation?.winner.model ?? null;
	});

	let hasCachedPricing = $derived(selectedModel?.pricing.cachedReadPerM != null);

	// Context-aware slider ceiling — never offer more tokens than the selected model can handle.
	// Falls back to 500K when no model is selected or contextWindow is unknown.
	let effectiveMax = $derived(selectedModel?.contextWindow ?? 500_000);
	let sliderStep = $derived(effectiveMax > 500_000 ? 5000 : 1000);
	let usagePct = $derived(effectiveMax > 0 ? Math.round((tokenInput / effectiveMax) * 100) : 0);
	let isNearLimit = $derived(usagePct >= 85 && usagePct < 100);
	let isAtLimit = $derived(usagePct >= 100);

	function formatTokens(n: number | null): string {
		if (n == null) return '—';
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
		if (n >= 1000) return `${Math.round(n / 1000)}K`;
		return n.toLocaleString();
	}

	// Auto-clamp URL state when the selected model's window shrinks below the current value.
	// Uses $effect so the clamp runs after derived values settle, avoiding write-during-render.
	$effect(() => {
		const cap = selectedModel?.contextWindow;
		if (cap != null && tokenInput > cap) {
			params.tokens = cap;
		}
	});

	function computeCost(
		pricing: ModelPricing,
		inputTokens: number,
		outputTokens: number,
		cachedPct: number
	): number | null {
		if (pricing.inputPricePerM == null || pricing.outputPricePerM == null) return null;
		const cachedInputTokens = Math.round(inputTokens * (cachedPct / 100));
		const uncachedInput = inputTokens - cachedInputTokens;
		const cachedRate = pricing.cachedReadPerM ?? pricing.inputPricePerM;
		return (
			(uncachedInput * pricing.inputPricePerM +
				cachedInputTokens * cachedRate +
				outputTokens * pricing.outputPricePerM) /
			1_000_000
		);
	}

	/** Render a request estimate, showing the free/unlimited sentinel readably. */
	function fmtRequests(n: number | null | undefined): string {
		if (n === Infinity) return 'Unlimited';
		return formatCompact(n);
	}

	let costPerRequest = $derived.by(() => {
		if (!selectedModel) return null;
		const inputTokens = tokenInput * 0.7;
		const outputTokens = tokenInput * 0.15;
		const effectiveCachedPct = hasCachedPricing ? cachedPctValue : 0;
		return computeCost(selectedModel.pricing, inputTokens, outputTokens, effectiveCachedPct);
	});

	let quotaEstimates = $derived.by(() => {
		if (!selectedModel) return null;

		// Free / unlimited models have no quota ceiling to estimate.
		if (quotaFor(selectedModel, plan.tier).unlimited) {
			return { per5h: Infinity, perWeek: Infinity, perMonth: Infinity };
		}

		// Prefer ground-truth official usage limits (scraped from Go docs),
		// scaled to the user's workload assumptions.
		const official = quotaFor(selectedModel, plan.tier);
		if (official.requestsPer5h > 0 && costPerRequest != null && costPerRequest > 0) {
			const refCost = computeCost(
				selectedModel.pricing,
				REFERENCE_TOKENS * 0.7,
				REFERENCE_TOKENS * 0.15,
				hasCachedPricing ? REFERENCE_CACHED_PCT : 0
			);
			if (refCost != null && refCost > 0) {
				const scale = costPerRequest / refCost;
				return {
					per5h: Math.round(official.requestsPer5h / scale),
					perWeek: Math.round(official.requestsPerWeek / scale),
					perMonth: Math.round(official.requestsPerMonth / scale)
				};
			}
			// Can't scale — use official numbers as-is
			return {
				per5h: official.requestsPer5h,
				perWeek: official.requestsPerWeek,
				perMonth: official.requestsPerMonth
			};
		}

		// Fall back to price-based estimation when no official limits exist
		if (costPerRequest == null || costPerRequest <= 0) return null;
		return {
			per5h: Math.floor(12 / costPerRequest),
			perWeek: Math.floor(30 / costPerRequest),
			perMonth: Math.floor(60 / costPerRequest)
		};
	});

	let burnLevel = $derived.by(() => {
		if (!selectedModel) return null;
		if (isFreePricing(selectedModel.pricing)) return 'free' as const;
		return burnRateFromPrice(
			(selectedModel.pricing.inputPricePerM ?? 0) + (selectedModel.pricing.outputPricePerM ?? 0)
		);
	});

	function handleTokensChange(value: number | number[]) {
		const next = Array.isArray(value) ? value[0] : value;
		if (typeof next === 'number') params.tokens = next;
	}

	function handleCachedChange(value: number | number[]) {
		const next = Array.isArray(value) ? value[0] : value;
		if (typeof next === 'number') params.cached = next;
	}

	type ScenarioValue = (typeof RECOMMENDATION_SCENARIO_VALUES)[number] | '';

	function handleScenarioChange(value: string | undefined) {
		if (value === undefined) {
			params.scenario = '';
			return;
		}
		const allowed = new Set<string>(RECOMMENDATION_SCENARIO_VALUES);
		const next: ScenarioValue = (allowed.has(value) ? value : '') as ScenarioValue;
		params.scenario = next;
	}

	function handleModelChange(value: string | undefined) {
		params.model = value ?? '';
	}

	// Combobox state
	let modelComboboxOpen = $state(false);
	let modelSearchQuery = $state('');

	let filteredModels = $derived.by(() => {
		const query = modelSearchQuery.toLowerCase();
		if (!query) return models;
		return models.filter(
			(m) =>
				m.name.toLowerCase().includes(query) ||
				m.provider.toLowerCase().includes(query) ||
				m.id.toLowerCase().includes(query)
		);
	});

	// Share / copy feedback
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	async function shareRecommendation() {
		if (typeof window === 'undefined') return;
		const shareUrl = window.location.href;
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(shareUrl);
			}
		} catch {
			// Clipboard might be unavailable; the URL is still in window.location.href.
		}
		copied = true;
		if (copyTimer) clearTimeout(copyTimer);
		copyTimer = setTimeout(() => {
			copied = false;
			copyTimer = null;
		}, 1500);
	}
</script>

<Card.Root class="border-border bg-card">
	<Card.Header class="pb-3">
		<div class="flex items-start gap-3">
			<span
				class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/10 dark:text-primary-strong"
				aria-hidden="true"
			>
				<Target class="size-4" />
			</span>
			<div class="min-w-0 flex-1">
				<Card.Title class="text-base font-semibold">
					Find the model that fits your workload
				</Card.Title>
				<Card.Description class="mt-1">
					Adjust two assumptions and get a quota-aware recommendation. The model below is the best
					fit for these settings.
				</Card.Description>
			</div>
			<CardHideButton {onHide} label="the workload fit card" />
		</div>
	</Card.Header>

	<Card.Content class="space-y-5 pt-0">
		<!-- Token slider — max tracks selectedModel.contextWindow (never exceeds what the model can offer) -->
		<div class="space-y-2">
			<div class="flex items-center justify-between gap-2">
				<Label for="recommend-tokens" class="text-sm text-muted-foreground">
					Avg. tokens per request
				</Label>
				<div class="flex items-center gap-2">
					<span class="text-sm font-medium text-foreground tabular-nums">
						{tokenInput.toLocaleString()}
					</span>
					{#if selectedModel?.contextWindow}
						<span
							class="hidden items-center gap-1 rounded-full border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground sm:inline-flex"
							title="{selectedModel.name} context window: {selectedModel.contextWindow.toLocaleString()} tokens"
						>
							<Gauge class="size-3" />
							{formatTokens(selectedModel.contextWindow)} max
						</span>
					{/if}
				</div>
			</div>
			<Slider
				id="recommend-tokens"
				type="single"
				value={tokenInput}
				onValueChange={handleTokensChange}
				min={1000}
				max={effectiveMax}
				step={sliderStep}
			/>
			<div class="flex justify-between text-xs text-muted-foreground/90">
				<span>1K</span>
				<span class="tabular-nums">{formatTokens(effectiveMax)}</span>
			</div>
			{#if selectedModel?.contextWindow}
				<div class="flex items-center justify-between gap-2">
					<div class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
						<div
							class={cn(
								'h-full rounded-full transition-all',
								isAtLimit ? 'bg-destructive' : isNearLimit ? 'bg-amber-500' : 'bg-primary'
							)}
							style="width: {Math.min(100, usagePct)}%"
							role="progressbar"
							aria-valuenow={usagePct}
							aria-valuemin={0}
							aria-valuemax={100}
							aria-label="Context usage"
						></div>
					</div>
					<span
						class={cn(
							'shrink-0 text-xs tabular-nums',
							isAtLimit
								? 'font-medium text-destructive'
								: isNearLimit
									? 'font-medium text-amber-600 dark:text-amber-400'
									: 'text-muted-foreground/90'
						)}
					>
						{usagePct}% of context
					</span>
				</div>
				{#if isAtLimit}
					<p class="flex items-center gap-1.5 text-xs text-destructive">
						<TriangleAlert class="size-3 shrink-0" />
						At the context limit for {selectedModel.name} — requests this large may be truncated.
					</p>
				{:else if isNearLimit}
					<p class="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
						<Info class="size-3 shrink-0" />
						Using {usagePct}% of {selectedModel.name}'s {formatTokens(selectedModel.contextWindow)} context
						window.
					</p>
				{/if}
			{/if}
		</div>

		<!-- Cached reads slider -->
		<div class="space-y-2">
			<div class="flex items-center justify-between">
				<Label for="recommend-cached" class="text-sm text-muted-foreground">Cached reads</Label>
				{#if selectedModel && !hasCachedPricing}
					<span class="text-xs text-muted-foreground/90">Not available for this model</span>
				{:else}
					<span class="text-sm font-medium text-foreground tabular-nums">
						{cachedPctValue}%
					</span>
				{/if}
			</div>
			<Slider
				id="recommend-cached"
				type="single"
				value={cachedPctValue}
				onValueChange={handleCachedChange}
				min={0}
				max={90}
				step={5}
				disabled={!hasCachedPricing}
			/>
			<div class="flex justify-between text-xs text-muted-foreground/90">
				<span>No cache</span>
				<span>90% cached</span>
			</div>
		</div>

		<!-- Scenario selector -->
		<div class="space-y-2">
			<Label for="recommend-scenario" class="text-sm text-muted-foreground">Task scenario</Label>
			<Select.Root type="single" value={scenarioValue} onValueChange={handleScenarioChange}>
				<Select.Trigger class="w-auto min-w-40" id="recommend-scenario">
					{SCENARIO_OPTIONS.find((o) => o.value === scenarioValue)?.label ?? 'Any task'}
				</Select.Trigger>
				<Select.Content>
					{#each SCENARIO_OPTIONS as option (option.value || 'any')}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</div>

		<!-- Live region announcing the recommendation update -->
		<div role="status" aria-live="polite" class="sr-only">
			{#if recommendation}
				Recommended {recommendation.winner.model.name} for {scenarioValue
					? (SCENARIO_LABELS[scenarioValue] ?? scenarioValue)
					: 'your workload'}.
			{/if}
		</div>

		<!-- Result card -->
		{#if recommendation && selectedModel && costPerRequest != null}
			<div
				class={cn(
					'flex flex-col gap-4 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:p-5',
					'ring-1 ring-primary/10'
				)}
			>
				<div class="flex flex-wrap items-baseline justify-between gap-2">
					<div>
						<div
							class="mb-1 text-xs font-medium tracking-wider text-primary uppercase dark:text-primary-strong"
						>
							Best fit for these assumptions
						</div>
						<div class="text-lg font-semibold text-foreground">
							{selectedModel.name}
						</div>
						<p class="mt-1 text-sm leading-relaxed text-muted-foreground">
							{recommendation.winner.rationale}
						</p>
					</div>
					{#if burnLevel}
						<Badge variant="outline" class={burnClasses(burnLevel)}>
							{#if burnLevel === 'free'}
								<InfinityIcon class="mr-1 size-3" /> {burnLabel(burnLevel)}
							{:else if burnLevel === 'slow'}
								<Snowflake class="mr-1 size-3" /> {burnLabel(burnLevel)}
							{:else if burnLevel === 'fast'}
								<Flame class="mr-1 size-3" /> {burnLabel(burnLevel)}
							{:else}
								<Thermometer class="mr-1 size-3" /> {burnLabel(burnLevel)}
							{/if}
						</Badge>
					{/if}
				</div>

				<div class="flex flex-col flex-wrap justify-start gap-2 sm:flex-row">
					<div class="rounded-lg border border-border bg-background/60 p-2.5 text-center">
						<div class="mb-1 flex items-center justify-center gap-1 text-xs text-muted-foreground">
							<Clock class="size-3" /> 5 Hours
						</div>
						<div class="text-lg font-medium text-foreground tabular-nums">
							{fmtRequests(quotaEstimates?.per5h)}
						</div>
						<div class="text-xs text-muted-foreground/90">requests</div>
					</div>
					<div class="rounded-lg border border-border bg-background/60 p-2.5 text-center">
						<div class="mb-1 text-xs text-muted-foreground">Week</div>
						<div class="text-lg font-medium text-foreground tabular-nums">
							{fmtRequests(quotaEstimates?.perWeek)}
						</div>
						<div class="text-xs text-muted-foreground/90">requests</div>
					</div>
					<div class="rounded-lg border border-border bg-background/60 p-2.5 text-center">
						<div class="mb-1 text-xs text-muted-foreground">Month</div>
						<div class="text-lg font-medium text-foreground tabular-nums">
							{fmtRequests(quotaEstimates?.perMonth)}
						</div>
						<div class="text-xs text-muted-foreground/90">requests</div>
					</div>
				</div>

				<!-- Also consider: runner-ups from the same ranking -->
				{#if recommendation.top.length > 1}
					<div class="space-y-2 border-t border-primary/10 pt-3">
						<div
							class="flex items-center gap-1.5 text-xs font-medium tracking-wider text-muted-foreground/90 uppercase"
						>
							<Layers class="size-3" />
							Also consider
						</div>
						<div class="flex flex-wrap gap-2">
							{#each recommendation.top.slice(1) as alt (alt.model.id)}
								<button
									type="button"
									onclick={() => handleModelChange(alt.model.id)}
									class="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
									aria-label={`Compare ${alt.model.name} instead`}
								>
									{alt.model.name}
									<span class="text-muted-foreground/90 tabular-nums">{alt.score.toFixed(1)}</span>
								</button>
							{/each}
						</div>
						<p class="text-xs text-muted-foreground/90">
							Ranked by the same fit · quota · quality blend. Click one to compare it directly.
						</p>
					</div>
				{/if}

				<!-- <div class="flex flex-wrap items-center gap-2">
					<Button
						href="https://opencode.ai/go?ref=ST810621HY"
						target="_blank"
						rel="noopener noreferrer"
					>
						Start with OpenCode Go
						<ArrowRight class="size-4" />
					</Button>
					<Button variant="outline" type="button" onclick={shareRecommendation}>
						{#if copied}
							<Check class="size-4 text-emerald-500" />
							Copied
						{:else}
							<Share class="size-4" />
							Share recommendation
						{/if}
					</Button>
				</div> -->

				<!-- Compare another model (searchable combobox) -->
				<div class="space-y-2 border-t border-border/60 pt-3">
					<Label id="recommend-model-label" class="text-sm text-muted-foreground">
						Compare another model
					</Label>
					<Popover.Root bind:open={modelComboboxOpen}>
						<Popover.Trigger>
							{#snippet child({ props })}
								<button
									{...props}
									type="button"
									role="combobox"
									aria-expanded={modelComboboxOpen}
									aria-controls="model-combobox-list"
									aria-labelledby="recommend-model-label"
									class="flex h-9 w-fit max-w-full items-center justify-between gap-2 rounded-4xl border border-input bg-input/30 px-3 py-1 text-sm transition-colors outline-none select-none hover:bg-input/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50"
								>
									<span class="min-w-0 truncate">
										{#if explicitModelId}
											{models.find((m) => m.id === explicitModelId)?.name ?? '— Pick a model —'}
										{:else if selectedModel}
											{selectedModel.name}
											<span class="text-muted-foreground max-sm:hidden">(recommended)</span>
										{:else}
											— Pick a model —
										{/if}
									</span>
									<ChevronsUpDown class="size-4 shrink-0 text-muted-foreground opacity-70" />
								</button>
							{/snippet}
						</Popover.Trigger>
						<Popover.Content
							class="w-(--bits-popover-trigger-width) min-w-60 p-0"
							sideOffset={4}
							align="start"
						>
							<Command.Root shouldFilter={false}>
								<Command.Input placeholder="Search models…" bind:value={modelSearchQuery} />
								<Command.Empty>No models found.</Command.Empty>
								<Command.List id="model-combobox-list" class="max-h-64 overflow-auto p-1">
									<Command.Group>
										<Command.Item
											value=""
											onSelect={() => {
												handleModelChange('');
												modelComboboxOpen = false;
												modelSearchQuery = '';
											}}
											class="cursor-pointer"
										>
											<Check
												class={cn('mr-2 size-4', !explicitModelId ? 'opacity-100' : 'opacity-0')}
											/>
											Use recommendation
										</Command.Item>
										{#each filteredModels as m (m.id)}
											<Command.Item
												value={m.id}
												onSelect={() => {
													handleModelChange(m.id);
													modelComboboxOpen = false;
													modelSearchQuery = '';
												}}
												class="cursor-pointer"
											>
												<Check
													class={cn(
														'mr-2 size-4',
														explicitModelId === m.id ? 'opacity-100' : 'opacity-0'
													)}
												/>
												<span class="truncate">{m.name}</span>
												<span class="ml-auto text-xs text-muted-foreground">
													{m.provider}
												</span>
											</Command.Item>
										{/each}
									</Command.Group>
								</Command.List>
							</Command.Root>
						</Popover.Content>
					</Popover.Root>
				</div>
			</div>
		{/if}
	</Card.Content>
</Card.Root>
