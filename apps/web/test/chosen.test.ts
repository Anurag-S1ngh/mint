import { expect, test } from "bun:test";

import { chosenIn, forgetChosen, keepChosen } from "../src/lib/chosen";

test("what was chosen is there again, only in the same search", () => {
	keepChosen("{}", new Set(["a", "b"]));
	expect([...chosenIn("{}")]).toEqual(["a", "b"]);
	expect(chosenIn('{"status":"waiting"}').size).toBe(0);
	forgetChosen();
	expect(chosenIn("{}").size).toBe(0);
});
