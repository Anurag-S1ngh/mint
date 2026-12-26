type Chosen = ReadonlySet<string>;

const NONE: Chosen = new Set();
let kept = { search: "", chosen: NONE };

/** The events someone chose, for when they open one and come back. */
export function keepChosen(search: string, chosen: Chosen) {
	kept = { search, chosen };
}

/** Another search starts with nothing chosen. */
export const chosenIn = (search: string) =>
	kept.search === search ? kept.chosen : NONE;

export const forgetChosen = () => keepChosen("", NONE);
