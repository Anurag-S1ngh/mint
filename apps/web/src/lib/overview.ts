import { useQuery } from "@tanstack/react-query";

import { type client, orpc } from "./orpc";

export type Overview = NonNullable<Awaited<ReturnType<typeof client.overview>>>;
export type App = Overview["apps"][number];

/** Not after one failure: that can be about one event. */
export const isDown = (app: App) => Boolean(app.paused_at ?? app.outage);

/** Often only while something is going on: every look costs database reads. */
export const BUSY = 2500;
export const QUIET = 10_000;

const isBusy = (overview: Overview | null | undefined) =>
	overview?.apps.some((app) => app.waiting > 0 || app.failing_since) ?? false;

/** The apps, addresses and limits of this sandbox. Every page uses it. */
export function useOverview() {
	// Only what is used. With `...query` every page would draw itself again each
	// time we look, even when nothing changed.
	const { data, error, isPending } = useQuery(
		orpc.overview.queryOptions({
			refetchInterval: ({ state }) => (isBusy(state.data) ? BUSY : QUIET),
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
