<script lang="ts">
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { EyeOff } from '@lucide/svelte';

	interface RestorableModel {
		key: string;
		name: string;
	}

	interface Props {
		/** Hidden rows that still exist in the catalog, in table order. */
		models: RestorableModel[];
		onRestore: (key: string) => void;
		onRestoreAll: () => void;
	}

	let { models, onRestore, onRestoreAll }: Props = $props();
</script>

<Popover.Root>
	<Popover.Trigger
		class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
		aria-label={`${models.length} hidden models — show them again`}
	>
		<EyeOff class="size-3.5" />
		Hidden
		<span class="font-mono text-foreground tabular-nums">{models.length}</span>
	</Popover.Trigger>
	<Popover.Content align="end" class="w-72">
		<Popover.Header>
			<Popover.Title>Hidden models</Popover.Title>
			<Popover.Description>
				Hidden models stay out of the table and its rankings on every plan. This list is saved in
				this browser, and Show puts a model back.
			</Popover.Description>
		</Popover.Header>
		<div class="mt-3 max-h-64 space-y-0.5 overflow-y-auto">
			{#each models as model (model.key)}
				<div
					class="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
				>
					<span class="min-w-0 truncate text-foreground">{model.name}</span>
					<button
						type="button"
						class="shrink-0 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
						aria-label={`Show ${model.name} again`}
						onclick={() => onRestore(model.key)}
					>
						Show
					</button>
				</div>
			{/each}
		</div>
		<!-- Outside the scroller: Bits UI focuses this panel's first tabbable node on open. -->
		<div class="mt-3 border-t border-border pt-3">
			<button
				type="button"
				class="text-xs font-medium text-foreground transition-colors hover:text-primary"
				onclick={onRestoreAll}
			>
				Show all models
			</button>
		</div>
	</Popover.Content>
</Popover.Root>
