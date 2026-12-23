<script lang="ts">
	import type { CanonicalBenchmarkRow } from '$lib/server/models';
	import { benchmarkHoverKey } from '$lib/benchmark-hover';

	interface Props {
		name: string;
		rows: CanonicalBenchmarkRow[];
		/** Benchmark name highlighted in the other columns, or null for no highlight. */
		activeKey: string | null;
		/** Benchmark name kept highlighted after the pointer leaves, or null. */
		pinnedKey: string | null;
		onHover: (key: string | null) => void;
		onTogglePin: (key: string) => void;
	}

	let { name, rows, activeKey, pinnedKey, onHover, onTogglePin }: Props = $props();

	function scoreLabel(row: CanonicalBenchmarkRow): string {
		const value = String(Number(row.score.toFixed(2)));
		return row.isPercentage ? `${value}%` : value;
	}

	/** One listener per list: moving between rows never flickers a null update. */
	function hoveredKey(event: PointerEvent): string | null {
		const row = (event.target as HTMLElement).closest('[data-benchmark-key]');
		return row?.getAttribute('data-benchmark-key') ?? null;
	}
</script>

<!-- Each result is its own snippet so the row's highlight states stay a
     small unit instead of inflating the list template's complexity. -->
{#snippet resultRow(row: CanonicalBenchmarkRow)}
	{@const key = benchmarkHoverKey(row.name)}
	{@const isActive = activeKey === key}
	{@const isPinned = pinnedKey === key}
	{@const isMuted = activeKey !== null && !isActive}
	<li>
		<button
			type="button"
			data-benchmark-key={key}
			aria-pressed={isPinned}
			title={isPinned ? 'Click to unpin this benchmark' : 'Click to pin this benchmark'}
			class="flex w-full items-start justify-between gap-3 rounded-md px-1 py-0.5 text-left text-xs transition-colors {isActive
				? 'bg-primary/10 ring-1 ring-primary/20'
				: ''} {isMuted ? 'opacity-45' : ''}"
			onfocus={() => onHover(key)}
			onblur={() => onHover(null)}
			onclick={() => onTogglePin(key)}
			onkeydown={(event) => {
				if (event.key === 'Escape' && isPinned) onTogglePin(key);
			}}
		>
			<span class={isActive ? 'text-foreground' : 'text-muted-foreground'}>
				{row.name}{#if row.metric}<span class="text-muted-foreground/90"> · {row.metric}</span>{/if}
				{#if row.comparable}
					<span
						class="ml-1 rounded border border-border px-1 py-px text-[9px] text-muted-foreground/90"
						>comparable</span
					>
				{/if}
				{#if row.source === 'llm-stats'}
					<span
						class="ml-1 rounded border border-border px-1 py-px text-[9px] text-muted-foreground/90"
						>llm-stats</span
					>
				{/if}
			</span>
			<span
				class="shrink-0 tabular-nums {isActive
					? 'font-semibold text-foreground'
					: 'text-foreground'}">{scoreLabel(row)}</span
			>
		</button>
	</li>
{/snippet}

{#if rows.length}
	<details open>
		<summary class="cursor-pointer text-sm text-foreground">
			{name} · {rows.length} result{rows.length === 1 ? '' : 's'}
		</summary>
		<ul
			class="mt-2 space-y-1.5"
			onpointermove={(event) => onHover(hoveredKey(event))}
			onpointerleave={() => onHover(null)}
		>
			{#each rows as row, index (`${row.source ?? 'models.dev'}|${row.name}|${row.metric ?? ''}|${row.score}|${index}`)}
				{@render resultRow(row)}
			{/each}
		</ul>
	</details>
{:else}
	<span class="text-xs text-muted-foreground/90">—</span>
{/if}
