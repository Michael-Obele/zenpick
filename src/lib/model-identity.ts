/**
 * One identity key for model ids and display names from any upstream source.
 *
 * modelgrep writes `claude-sonnet-5.5`, models.dev writes `claude-sonnet-5-5`,
 * and the plan data writes `x-ai/grok-4.7` where models.dev writes `xai/grok-4.7`.
 * Every join folds both sides through this function, so a spelling difference
 * can never silently drop published data again.
 *
 * The live bundles have no collisions under this key. A collision would mean
 * two genuinely different ids differ only by punctuation; in that case the
 * caller must keep its exact match first and treat the folded lookup as a
 * recovery path, not as proof of identity.
 */
export function modelIdentityKey(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}
