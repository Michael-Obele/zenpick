<script lang="ts">
	import { EyeOff } from '@lucide/svelte';

	interface Props {
		/** Omit to render nothing: embedded cards have no homepage to hide from. */
		onHide?: () => void;
		/** What is being hidden, completing the accessible label ("Hide the agent stack card"). */
		label: string;
	}

	let { onHide, label }: Props = $props();
</script>

{#if onHide}
	<button
		type="button"
		class="-mt-1 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
		onclick={onHide}
		aria-label="Hide {label}"
		title="Hide this card"
	>
		<EyeOff class="size-3.5" />
	</button>
{/if}
