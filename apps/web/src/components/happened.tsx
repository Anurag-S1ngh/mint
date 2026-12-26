import { useNow } from "@/lib/format";
import { whatHappened } from "@/lib/status";

/** On its own, so the clock doesn't draw the whole list again every second. */
export function Happened(props: {
	outage: Parameters<typeof whatHappened>[0];
}) {
	return whatHappened(props.outage, useNow());
}
