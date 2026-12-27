import { useQuery } from "@tanstack/react-query";

import { type client, orpc } from "./orpc";

export type Overview = NonNullable<Awaited<ReturnType<typeof client.overview>>>;
export type App = Overview["apps"][number];

export { isDown } from "./now";

/** Often only while something is going on: every look costs database reads. */
export const BUSY = 2500;
export const QUIET = 10_000;

/** In a tab nobody looks at, only for its name, and only for the first hour. */
const HIDDEN = 60_000;
const HIDDEN_FOR = 60 * 60_000;
let hiddenAt = Date.now();
document.addEventListener("visibilitychange", () => {
	hiddenAt = Date.now();
});
const whileHidden = () =>
	Date.now() - hiddenAt < HIDDEN_FOR ? HIDDEN : (false as const);

const isBusy = (overview: Overview | null | undefined) =>
	overview?.apps.some((app) => app.waiting > 0 || app.failing_since) ?? false;

/** The apps, addresses and limits of this sandbox. Every page uses it. */
export function useOverview() {
	// Only what is used. With `...query` every page would draw itself again each
	// time we look, even when nothing changed.
	const { data, error, isPending } = useQuery(
		orpc.overview.queryOptions({
			refetchInterval: ({ state }) => {
				if (document.hidden) return whileHidden();
				return isBusy(state.data) ? BUSY : QUIET;
			},
			refetchIntervalInBackground: true,
		}),
	);
	return {
		data,
		error,
		isPending,
		/** How often the other parts of a page should look. */
		interval: isBusy(data) ? BUSY : QUIET,
		nameOf: (id: string) =>
			[...(data?.apps ?? []), ...(data?.removedApps ?? [])].find(
				(app) => app.id === id,
			)?.name ?? "Removed app",
	};
}

type Event = Awaited<ReturnType<typeof client.events>>[number];

/** The overview can be done first. Then a list is still a step behind. */
export const isAnyWaiting = (events: Event[] | undefined) =>
	events?.some(({ deliveries }) =>
		deliveries.some((one) => one.status === "waiting"),
	) ?? false;

/** How many of them we get at the most. */
export const LATEST = 50;

/** The latest events. Every part of a page shares this one answer. */
export function useLatest() {
	const { interval } = useOverview();
	return useQuery(
		orpc.events.queryOptions({
			input: {},
			refetchInterval: ({ state }) =>
				isAnyWaiting(state.data) ? BUSY : interval,
		}),
	);
}
