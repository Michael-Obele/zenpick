<script lang="ts">
	import type { CompareModel } from '$lib/compare-model';
	import { GAMEFEEL_META } from '$lib/gamefeel';
	import CompareRow from './CompareRow.svelte';

	interface Props {
		models: CompareModel[];
	}

	let { models }: Props = $props();

	/** The section note carries the CSV fetch date, not a per-row build time. */
	let capturedOn = $derived(models.find((m) => m.go?.gamefeel)?.go?.gamefeel?.capturedOn ?? null);
</script>

<!-- Its own section, never merged into Coding: the overall score is a
     game-development average, not a general coding index. -->
<CompareRow
	label="Gamefeel v1.4"
	{models}
	getValue={(m) => m.go?.gamefeel?.overall ?? null}
	hint="game-dev · 0-100"
>
	{#snippet format(value, isBest, m)}
		<div class="flex items-center gap-2">
			<div class="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
				<div
					class="h-full rounded-full bg-teal-500"
					style="width: {value == null ? 0 : Math.min(100, value)}%"
				></div>
			</div>
			<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
				>{value == null ? '—' : value.toFixed(1)}</span
			>
			{#if m.go?.gamefeel}
				<span class="text-[10px] text-muted-foreground/70">{m.go.gamefeel.effort}</span>
			{/if}
		</div>
	{/snippet}
</CompareRow>

<CompareRow
	label="Gamefeel · Coding create"
	{models}
	getValue={(m) => m.go?.gamefeel?.create ?? null}
	hint="0-100"
>
	{#snippet format(value, isBest)}
		<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
			>{value == null ? '—' : value.toFixed(1)}</span
		>
	{/snippet}
</CompareRow>

<CompareRow
	label="Gamefeel · Coding bugfix"
	{models}
	getValue={(m) => m.go?.gamefeel?.bugfix ?? null}
	hint="0-100"
>
	{#snippet format(value, isBest)}
		<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
			>{value == null ? '—' : value.toFixed(1)}</span
		>
	{/snippet}
</CompareRow>

<div
	class="border-t border-border/60 bg-muted px-3 py-2 text-xs text-muted-foreground"
	style="grid-column: 1 / -1"
>
	<a
		class="underline underline-offset-2 hover:text-foreground"
		href={GAMEFEEL_META.url}
		target="_blank"
		rel="noopener noreferrer">{GAMEFEEL_META.label}</a
	>
	· {GAMEFEEL_META.description}
	{#if capturedOn}· data fetched {capturedOn}{/if}
</div>
