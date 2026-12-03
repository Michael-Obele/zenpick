import { describe, expect, it } from 'vite-plus/test';
import { benchmarkHoverKey } from './benchmark-hover';

describe('benchmarkHoverKey', () => {
	it('matches the same benchmark regardless of case or spacing', () => {
		expect(benchmarkHoverKey("  Humanity's   Last Exam ")).toBe("humanity's last exam");
		expect(benchmarkHoverKey('BrowseComp')).toBe(benchmarkHoverKey('  BROWSECOMP  '));
	});

	it('keeps different benchmarks distinct', () => {
		expect(benchmarkHoverKey('BrowseComp')).not.toBe(benchmarkHoverKey('Terminal-Bench'));
	});
});
