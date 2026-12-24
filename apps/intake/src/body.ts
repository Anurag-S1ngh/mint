/**
 * Returns the body as text only if that text turns back into the same bytes.
 * D1 takes text far more cheaply than bytes, but signatures need every byte.
 */
export function exactText(body: ArrayBuffer) {
	try {
		// "fatal" refuses invalid UTF-8; "ignoreBOM" keeps a leading byte-order mark.
		const text = new TextDecoder("utf-8", {
			fatal: true,
			ignoreBOM: true,
		}).decode(body);
		// SQLite can cut text off at a zero character.
		return text.includes("\0") ? null : text;
	} catch {
		return null;
	}
}
