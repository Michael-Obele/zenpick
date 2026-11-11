<script lang="ts">
	import type { CanonicalBenchmarkRow } from '$lib/server/models';

	interface Props {
		name: string;
		rows: CanonicalBenchmarkRow[];
	}

	let { name, rows }: Props = $props();

	function scoreLabel(row: CanonicalBenchmarkRow): string {
		const value = String(Number(row.score.toFixed(2)));
		return row.isPercentage ? `${value}%` : value;
	}
</script>

{#if rows.length}
	<details open>
		<summary class="cursor-pointer text-sm text-foreground">
			{name} · {rows.length} result{rows.length === 1 ? '' : 's'}
		</summary>
		<ul class="mt-2 space-y-1.5">
			{#each rows as row (`${row.name}|${row.metric ?? ''}|${row.score}`)}
				<li class="flex items-start justify-between gap-3 text-xs">
					<span class="text-muted-foreground">
						{row.name}{#if row.metric}<span class="text-muted-foreground/60">
								· {row.metric}</span
							>{/if}
						{#if row.comparable}
							<span
								class="ml-1 rounded border border-border px-1 py-px text-[9px] text-muted-foreground/70"
								>comparable</span
							>
						{/if}
					</span>
					<span class="shrink-0 text-foreground tabular-nums">{scoreLabel(row)}</span>
				</li>
			{/each}
		</ul>
	</details>
{:else}
	<span class="text-xs text-muted-foreground/40">—</span>
{/if}
