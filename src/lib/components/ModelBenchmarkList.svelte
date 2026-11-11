<script lang="ts">
	import type { GoModel } from '$lib/types/models';
	import { benchmarkToPercent, benchmarkSourceNote } from '$lib/compare-defaults';
	import EstimateBadge from './EstimateBadge.svelte';

	interface Props {
		model: GoModel;
	}

	let { model }: Props = $props();

	/** Five general benchmarks; Gamefeel is its own section below this one. */
	let rows = $derived([
		{
			label: 'Coding',
			value: model.benchmarks.coding,
			note: benchmarkSourceNote(model.benchmarks._meta?.coding),
			estimate: model.benchmarks._meta?.coding?.estimate === true
		},
		{ label: 'Reasoning', value: model.benchmarks.reasoning, note: null, estimate: false },
		{
			label: 'Math',
			value: model.benchmarks.math,
			note: benchmarkSourceNote(model.benchmarks._meta?.math),
			estimate: false
		},
		{
			label: 'SciCode',
			value: benchmarkToPercent(model.benchmarks.sweBenchVerified, 'sweBenchVerified'),
			note: null,
			estimate: false
		}
	]);

	/** Same bar scale as the rest of the drawer (60 is a full bar). */
	function barWidth(value: number | null): number {
		if (!value || value < 1) return 0;
		return Math.min(100, Math.round((value / Math.max(60, value)) * 100));
	}
</script>

<section>
	<h3 class="mb-2 text-sm font-medium text-muted-foreground">Benchmarks</h3>
	<div class="space-y-3">
		{#each rows as bench (bench.label)}
			{#if bench.value !== null}
				<div>
					<div class="mb-1 flex justify-between text-sm">
						<span class="text-muted-foreground">
							{bench.label}
							{#if bench.estimate}
								<EstimateBadge />
							{/if}
							{#if bench.note}
								<span class="ml-1 text-[10px] text-muted-foreground/70">via {bench.note}</span>
							{/if}
						</span>
						<span class="font-medium text-foreground tabular-nums">{bench.value.toFixed(1)}</span>
					</div>
					<div class="h-2 w-full overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full bg-violet-500"
							style="width: {barWidth(bench.value)}%"
						></div>
					</div>
				</div>
			{/if}
		{/each}
	</div>
</section>
