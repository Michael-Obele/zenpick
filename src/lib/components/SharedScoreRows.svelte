<script lang="ts">
	import type { CompareModel } from '$lib/compare-model';
	import CompareRow from './CompareRow.svelte';

	interface Props {
		models: CompareModel[];
	}

	let { models }: Props = $props();

	/**
	 * Published scores shared by every plan. modelgrep's newer composite blocks
	 * carry these for closed models whose Artificial Analysis block is sparse,
	 * so they are the extra columns that make Zed / Copilot rows readable.
	 */
	const rows: {
		label: string;
		hint: string;
		kind: 'score' | 'elo';
		value: (m: CompareModel) => number | null;
	}[] = [
		{
			label: 'Science',
			hint: '0-100',
			kind: 'score',
			value: (m) => m.benchmarks.scienceScore ?? null
		},
		{
			label: 'Agents',
			hint: '0-100',
			kind: 'score',
			value: (m) => m.benchmarks.agentScore ?? null
		},
		{
			label: 'Design Elo',
			hint: 'UI preference',
			kind: 'elo',
			value: (m) => m.benchmarks.designElo ?? null
		},
		{
			label: 'Instruction Elo',
			hint: 'LMArena',
			kind: 'elo',
			value: (m) => m.benchmarks.instructionElo ?? null
		},
		{
			label: 'LMArena Elo',
			hint: 'chat',
			kind: 'elo',
			value: (m) => m.benchmarks.lmarenaElo ?? null
		}
	];
</script>

{#each rows as row (row.label)}
	<CompareRow
		label={row.label}
		{models}
		getValue={row.value}
		hint={row.hint}
		tieDecimals={row.kind === 'elo' ? 0 : 1}
	>
		{#snippet format(value, isBest)}
			<span class="tabular-nums {isBest ? 'font-semibold text-foreground' : 'text-foreground'}"
				>{value == null
					? '—'
					: row.kind === 'elo'
						? Math.round(value).toLocaleString()
						: String(Number(value.toFixed(1)))}</span
			>
		{/snippet}
	</CompareRow>
{/each}
