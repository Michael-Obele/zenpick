/**
 * Cross-column benchmark highlight.
 *
 * Published benchmark lists are not a head-to-head table: two models can report
 * the same benchmark with different metrics or versions. The shared highlight
 * therefore keys on the benchmark NAME only, so hovering "BrowseComp · accuracy"
 * also lines up "BrowseComp · pass@1" in another column — the metric stays
 * visible in each row so the difference is never hidden by the highlight.
 */

/** Stable, human-name match key: case- and whitespace-insensitive. */
export function benchmarkHoverKey(name: string): string {
	return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
