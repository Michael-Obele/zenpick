<script lang="ts">
	import type { CompareModel } from '$lib/compare-model';
	import type { CanonicalBenchmarkRow } from '$lib/server/models';
	import PublishedBenchmarkList from './PublishedBenchmarkList.svelte';

	interface Props {
		models: CompareModel[];
		canonical: CanonicalBenchmarkRow[];
	}

	let { models, canonical }: Props = $props();

	/** Shared across columns so one hovered result highlights every model's row. */
	let activeBenchmark = $state<string | null>(null);

	/** Canonical benchmark rows grouped by Go model id. */
	let byModel = $derived.by(() => {
		const grouped: Record<string, CanonicalBenchmarkRow[]> = {};
		for (const row of canonical) (grouped[row.id] ??= []).push(row);
		return grouped;
	});

	function rowsFor(m: CompareModel): CanonicalBenchmarkRow[] {
		return m.go ? (byModel[m.go.id] ?? []) : [];
	}
</script>

<!-- Deliberately NOT a head-to-head: the same benchmark name can carry a
     different version or metric, so a crown would compare different tests. -->
<div
	class="sticky left-0 z-10 flex items-center border-t border-border bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
>
	Published benchmarks
</div>
<div
	class="border-t border-l border-border/60 bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground"
	style="grid-column: 2 / -1"
>
	Each list is that model's own published results. Read each list on its own; benchmark versions and
	metrics differ. Hover or focus a result to line up that benchmark across the columns. Lists appear
	for Go rows; static-plan rows show a dash. “Comparable” marks a pair reported by at least three
	catalog models.
</div>
<div
	class="sticky left-0 z-10 flex items-center border-t border-border/60 bg-muted px-2 py-2.5 text-sm font-medium text-muted-foreground sm:px-3"
>
	Results
</div>
{#each models as m (m.key)}
	<div class="border-t border-l border-border/60 px-3 py-2.5">
		<PublishedBenchmarkList
			name={m.name}
			rows={rowsFor(m)}
			activeKey={activeBenchmark}
			onHover={(key) => (activeBenchmark = key)}
		/>
	</div>
{/each}
