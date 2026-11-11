<script lang="ts">
	import { GAMEFEEL_META, type GamefeelScore } from '$lib/gamefeel';

	interface Props {
		gamefeel: GamefeelScore;
	}

	let { gamefeel }: Props = $props();

	let rows = $derived([
		{ label: 'Overall', value: gamefeel.overall },
		{ label: 'Coding · create', value: gamefeel.create },
		{ label: 'Coding · bugfix', value: gamefeel.bugfix }
	]);

	/** Same bar scale as the drawer's general benchmarks (60 is a full bar). */
	function barWidth(value: number | null): number {
		if (!value || value < 1) return 0;
		return Math.min(100, Math.round((value / Math.max(60, value)) * 100));
	}
</script>

<section>
	<h3 class="mb-1 text-sm font-medium text-muted-foreground">{GAMEFEEL_META.label}</h3>
	<p class="mb-2 text-xs text-muted-foreground">
		{GAMEFEEL_META.description}
		<a
			class="underline underline-offset-2 hover:text-foreground"
			href={GAMEFEEL_META.url}
			target="_blank"
			rel="noopener noreferrer">Source</a
		>
	</p>
	<div class="space-y-3">
		{#each rows as row (row.label)}
			{#if row.value !== null}
				<div>
					<div class="mb-1 flex justify-between text-sm">
						<span class="text-muted-foreground">{row.label}</span>
						<span class="font-medium text-foreground tabular-nums">{row.value.toFixed(1)}</span>
					</div>
					<div class="h-2 w-full overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full bg-teal-500"
							style="width: {barWidth(row.value)}%"
						></div>
					</div>
				</div>
			{/if}
		{/each}
	</div>
	<p class="mt-2 text-xs text-muted-foreground">
		{gamefeel.effort} effort
		{#if gamefeel.pricePerTaskUsd != null}
			· ${gamefeel.pricePerTaskUsd.toFixed(2)} per task
		{/if}
		· fetched {gamefeel.capturedOn}
	</p>
</section>
