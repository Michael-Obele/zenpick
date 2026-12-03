<script lang="ts">
	import { Switch } from '$lib/components/ui/switch';
	import { plan as planState } from '$lib/stores/plan.svelte';
</script>

<!-- Quota-limit plan: defaults to the $10 Go plan; Go Plus users flip it
     to read their own higher allowances. It changes only Go quota figures and
     appears wherever the selection contains a Go model, including /compare. -->
<div class="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5">
	<Switch
		checked={planState.tier === 'plus'}
		onCheckedChange={(v) => planState.set(v ? 'plus' : 'go')}
		size="sm"
		aria-label="Show Go Plus quota limits"
	/>
	<button
		type="button"
		class="text-xs font-medium transition-colors"
		onclick={() => planState.toggle()}
		title="Show quota limits for a different OpenCode Go plan"
	>
		{#if planState.tier === 'plus'}
			<span class="text-amber-600 dark:text-amber-400">Go Plus limits</span>
		{:else}
			<span class="text-muted-foreground">Go limits</span>
		{/if}
	</button>
</div>
