import type { App } from "./overview";

type TestApp = Pick<App, "id" | "name" | "test_mode" | "failing_since">;
type Outage = { app_id: string; recovered_at: number | null };

/** How far a new visitor is with breaking and fixing a test app. */
export function firstSteps<One extends Outage>(
	apps: TestApp[],
	outages: One[],
) {
	// Trouble at an app of their own says nothing about these steps.
	const testApps = apps.filter((one) => one.test_mode);
	const app =
		testApps.find((one) => one.failing_since) ??
		testApps.find((one) => one.test_mode !== "ok") ??
		testApps[0];
	if (!app) return null;
	const isFixed = outages.some((outage) => outage.recovered_at);
	const wasDown = outages.some((outage) =>
		testApps.some((one) => one.id === outage.app_id),
	);
	const isBroken = isFixed || wasDown || app.test_mode !== "ok";
	const isSent = isFixed || (isBroken && Boolean(app.failing_since));
	return {
		name: app.name,
		/** How many of the 3 steps are done. */
		done: Number(isBroken) + Number(isSent) + Number(isFixed),
		/** The last outage of a test app that is over. */
		fixed: outages.find(
			(outage) =>
				outage.recovered_at && testApps.some((one) => one.id === outage.app_id),
		),
		/** The control on the test bench that each step is about. */
		controls: [modeId(app.id, "fail"), SEND_ID, modeId(app.id, "ok")],
	};
}

export const SEND_ID = "send-10";
export const modeId = (app: string, mode: string) => `${mode}-${app}`;
