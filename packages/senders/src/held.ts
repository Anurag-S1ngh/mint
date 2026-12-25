// Per sender. Past either limit we save nothing and answer with an error, so
// fakes can't fill the database and a real sender tries again later.
export const MAX_HELD_EVENTS = 1000;
export const MAX_HELD_BYTES = 50_000_000;
