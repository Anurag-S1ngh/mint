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
	const query = useQuery(
		orpc.overview.queryOptions({
			refetchInterval: ({ state }) => (isBusy(state.data) ? BUSY : QUIET),
		}),
	);
	return {
		...query,
		/** How often the other parts of a page should look. */
		interval: isBusy(query.data) ? BUSY : QUIET,
		nameOf: (id: string) =>
			[...(query.data?.apps ?? []), ...(query.data?.removedApps ?? [])].find(
				(app) => app.id === id,
			)?.name ?? "Removed app",
	};
}

/** The latest events. Every part of a page shares this one answer. */
export function useLatest() {
	const { interval } = useOverview();
	return useQuery(
		orpc.events.queryOptions({ input: {}, refetchInterval: interval }),
	);
}
