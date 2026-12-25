import { expect, test } from "bun:test";

import { failingText } from "../src/alert-text";

test("an alert says in plain words what went wrong last", () => {
	const lastSentence = (lastReply: string) =>
		failingText({
			app: "Orders",
			reminder: false,
			downFor: 600_000,
			waiting: 2,
			lastReply,
			stopsIn: null,
		}).match(/waiting\. (.+) We keep/)?.[1];
	expect(lastSentence("500")).toBe("Its last answer was error 500.");
	expect(lastSentence("No reply within 10 seconds")).toBe(
		"It didn't reply within 10 seconds.",
	);
	expect(lastSentence("Could not connect: Connection refused.")).toBe(
		"Could not connect: Connection refused.",
	);
});
