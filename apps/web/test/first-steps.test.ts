import { describe, expect, test } from "bun:test";

import { firstSteps, modeId, SEND_ID } from "../src/lib/first-steps";

type Apps = Parameters<typeof firstSteps>[0];
type One = Apps[number];

const orders = (rest: Partial<One> = {}): One => ({
	id: "orders",
	name: "Orders",
	test_mode: "ok",
	failing_since: null,
	...rest,
});
const stock = (rest: Partial<One> = {}) =>
	orders({ id: "stock", name: "Stock", ...rest });
const open = (app_id = "orders") => ({ app_id, recovered_at: null });

/** What is next, and the control it leads to. */
const next = (apps: Apps, outages: Parameters<typeof firstSteps>[1] = []) => {
	const at = firstSteps(apps, outages);
	return [at?.name, at?.done, at?.controls[at.done]];
};

describe("the step that is next leads to its control", () => {
	test("first to Fail", () => {
		expect(next([orders(), stock()])).toEqual([
			"Orders",
			0,
			modeId("orders", "fail"),
		]);
	});

	test("then to the button that sends", () => {
		expect(next([orders({ test_mode: "fail" }), stock()])).toEqual([
			"Orders",
			1,
			SEND_ID,
		]);
	});

	test("then to Succeed", () => {
		const apps = [orders({ test_mode: "fail", failing_since: 1 }), stock()];
		expect(next(apps, [open()])).toEqual(["Orders", 2, modeId("orders", "ok")]);
	});

	test("to the app that was broken, also when that is the other one", () => {
		const apps = [orders(), stock({ test_mode: "fail", failing_since: 1 })];
		expect(next(apps, [open("stock")])).toEqual([
			"Stock",
			2,
			modeId("stock", "ok"),
		]);
	});

	test("to nothing once it is back", () => {
		expect(
			next([orders(), stock()], [{ app_id: "orders", recovered_at: 2 }]),
		).toEqual(["Orders", 3, undefined]);
	});
});

test("trouble at their own app is no step", () => {
	const own = orders({ id: "own", test_mode: null, failing_since: 1 });
	expect(next([own, orders()], [open("own")])).toEqual([
		"Orders",
		0,
		modeId("orders", "fail"),
	]);
	expect(firstSteps([own], [])).toBeNull();
});

test("it ends with the last outage of a test app that is over", () => {
	const outages = [
		{ id: 4, app_id: "orders", recovered_at: null },
		{ id: 3, app_id: "own", recovered_at: 9 },
		{ id: 2, app_id: "orders", recovered_at: 8 },
		{ id: 1, app_id: "orders", recovered_at: 7 },
	];
	expect(firstSteps([orders()], outages)?.fixed?.id).toBe(2);
	expect(firstSteps([orders()], outages.slice(0, 1))?.fixed).toBeUndefined();
});
