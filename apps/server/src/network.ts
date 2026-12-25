/**
 * What counts as one visitor's network. One IPv6 customer has billions of
 * addresses that share the first half, so only that half says anything.
 */
export function networkOf(ip: string | undefined) {
	if (!ip?.includes(":")) return ip ?? null;
	const [start = "", end] = ip.split("::");
	const groups = start ? start.split(":") : [];
	if (end !== undefined) {
		const after = end ? end.split(":").length : 0;
		while (groups.length < 8 - after) groups.push("0");
	}
	return groups.slice(0, 4).join(":");
}
