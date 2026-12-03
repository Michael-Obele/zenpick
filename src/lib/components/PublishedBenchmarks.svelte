<script lang="ts">
	import type { CompareModel } from '$lib/compare-model';
	import { modelIdentityKey } from '$lib/model-identity';
	import type { CanonicalBenchmarkRow } from '$lib/server/models';
	import PublishedBenchmarkList from './PublishedBenchmarkList.svelte';

	interface Props {
		models: CompareModel[];
		canonical: CanonicalBenchmarkRow[];
	}

	let { models, canonical }: Props = $props();

	/** Shared across columns so one hovered result highlights every model's row. */
	let activeBenchmark = $state<string | null>(null);

	/**
	 * Canonical rows are published per models.dev canonical id but carry the Go
	 * id as `id`. Index both: Go columns join on the Go id, static-plan columns
	 * join on their modelgrep id, which models.dev uses as the canonical key.
	 */
	let byModel = $derived.by(() => {
		const go = new Map<string, CanonicalBenchmarkRow[]>();
		const byCanonicalId = new Map<string, CanonicalBenchmarkRow[]>();
		for (const row of canonical) {
			const goKey = modelIdentityKey(row.id);
			const canonicalKey = modelIdentityKey(row.canonicalId);
			(go.get(goKey) ?? go.set(goKey, []).get(goKey)!).push(row);
			(
				byCanonicalId.get(canonicalKey) ?? byCanonicalId.set(canonicalKey, []).get(canonicalKey)!
			).push(row);
		}
		return { go, byCanonicalId };
	});

	function rowsFor(m: CompareModel): CanonicalBenchmarkRow[] {
		if (m.go) return byModel.go.get(modelIdentityKey(m.go.id)) ?? [];
		const key = m.modelgrepId;
		return key ? (byModel.byCanonicalId.get(modelIdentityKey(key)) ?? []) : [];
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
	metrics differ. Hover or focus a result to line up that benchmark across the columns. A list
	appears when models.dev publishes one for that model, on Go or on a static plan; otherwise the
	column shows a dash. “Comparable” marks a pair reported by at least three catalog models.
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
