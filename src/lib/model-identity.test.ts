import { describe, expect, it } from 'vite-plus/test';
import { modelIdentityKey } from './model-identity';

describe('modelIdentityKey', () => {
	it('folds dots, hyphens and slashes to the same key', () => {
		expect(modelIdentityKey('anthropic/claude-sonnet-5.5')).toBe(
			modelIdentityKey('anthropic/claude-sonnet-5-5')
		);
	});

	it('folds maker-prefix spelling differences', () => {
		expect(modelIdentityKey('x-ai/grok-4.7')).toBe(modelIdentityKey('xai/grok-4.7'));
	});

	it('folds spaced display names to id-like keys', () => {
		expect(modelIdentityKey('GPT-5.6 Luna')).toBe(modelIdentityKey('gpt-5-6-luna'));
	});

	it('is case-insensitive and keeps distinct models distinct', () => {
		expect(modelIdentityKey('GLM-5.3')).toBe(modelIdentityKey('glm-5-3'));
		expect(modelIdentityKey('gpt-5.6-luna')).not.toBe(modelIdentityKey('gpt-5.6-luna-pro'));
	});
});
