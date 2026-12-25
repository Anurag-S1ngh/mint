/** Names that only mean something inside a private network. */
const LOCAL =
	/(^|\.)(localhost|local|localdomain|internal|intranet|private|corp|home|lan|test|invalid|onion|arpa)$/;

/**
 * Checks where a visitor wants their events sent, so nobody can use Mint to
 * reach into a private network. `ours` are Mint's own addresses.
 *
 * A normal name can still point to a private IP address, today or later. That
 * is refused by Cloudflare itself each time we connect.
 */
export function checkAddress(
	address: string,
	ours: string[],
): { url: string } | { error: string } {
	if (!URL.canParse(address)) {
		return {
			error:
				"This isn't a full address. It looks like https://shop.example.com/webhooks.",
		};
	}
	const url = new URL(address);
	if (url.protocol !== "https:") {
		return { error: "Use an address that starts with https://." };
	}
	if (url.username || url.password) {
		return { error: "Leave the user name and password out of the address." };
	}
	if (url.port) {
		return { error: "Leave the port out. We only send to the normal one." };
	}
	// "localhost." with a dot at the end is the same place.
	const host = url.hostname.replace(/\.+$/, "");
	// The URL parser has already turned 2130706433 or 0x7f.1 into 127.0.0.1.
	if (host.startsWith("[") || /^\d+(\.\d+){3}$/.test(host)) {
		return { error: "Use a name like shop.example.com, not an IP address." };
	}
	if (!host.includes(".") || LOCAL.test(host)) {
		return { error: "We can only send to an address on the public internet." };
	}
	if (ours.some((own) => new URL(own).hostname === host)) {
		return { error: "This is Mint's own address. Use the one of your app." };
	}
	url.hostname = host;
	url.hash = "";
	return { url: url.href };
}
