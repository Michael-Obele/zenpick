import { afterEach, describe, expect, it } from 'vite-plus/test';
import { render } from 'svelte/server';
import GoPlanTierToggle from './GoPlanTierToggle.svelte';
import { plan } from '$lib/stores/plan.svelte';

/** SSR smoke test: the label is driven by the shared plan tier, not local state. */
function body(): string {
	return render(GoPlanTierToggle, { props: {} }).body.replace(/\s+/g, ' ');
}

describe('GoPlanTierToggle', () => {
	// The plan store is module-scoped; a failed assertion must not leak "plus"
	// into other tests sharing the same worker.
	afterEach(() => plan.set('go'));

	it('shows Go limits by default and Go Plus limits once the store is switched', () => {
		const go = body();
		expect(go).toContain('>Go limits<');
		expect(go).toContain('aria-label="Show Go Plus quota limits"');
		expect(go).toContain('title="Show quota limits for a different OpenCode Go plan"');

		plan.set('plus');
		const plus = body();
		expect(plus).toContain('>Go Plus limits<');
		expect(plus).not.toContain('>Go limits<');
	});
});
