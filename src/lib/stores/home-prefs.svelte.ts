import { PersistedState } from 'runed';

/**
 * Browser-local homepage preferences
 * ----------------------------------
 * Kept out of the URL on purpose: hiding the agent stack, the workload card or
 * a few models is a personal reading preference, not part of the question a
 * share link carries. `PersistedState` (runed) writes them to localStorage and
 * syncs changes across tabs, so the choice survives reloads and never pollutes
 * a link.
 *
 * SSR note: on the server there is no `window`, so `PersistedState` holds the
 * initial value. Components read these only after mount (see the homepage), so
 * the server and the first client render agree and hydration stays clean.
 */

/** Homepage cards a visitor can hide. `true` means hidden. */
export interface HiddenHomeCards {
	agentStack: boolean;
	workloadFit: boolean;
}

/** Nothing hidden — also the SSR value before localStorage is read. */
export const DEFAULT_HIDDEN_HOME_CARDS: HiddenHomeCards = {
	agentStack: false,
	workloadFit: false
};

/** Which homepage cards are hidden, persisted per browser. */
export const hiddenHomeCards = new PersistedState<HiddenHomeCards>(
	'zenpick:hidden-home-cards',
	DEFAULT_HIDDEN_HOME_CARDS
);

/** Catalog row keys hidden from the model table, persisted per browser. */
export const hiddenModelKeys = new PersistedState<string[]>('zenpick:hidden-model-keys', []);
