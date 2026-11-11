<script lang="ts">
	interface Props {
		/** Extra context for the hover title; the visible text stays "est.". */
		title?: string;
	}

	let { title = 'Third-party estimate, not a measured benchmark' }: Props = $props();
</script>

<span
	class="shrink-0 rounded border border-border px-1 py-px text-[9px] leading-none text-muted-foreground uppercase"
	{title}>est.</span
>
