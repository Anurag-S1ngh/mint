import { useMutation } from "@tanstack/react-query";

import { orpc, queryClient } from "@/lib/orpc";
import { Button, Page, Problem } from "./basics";

/** What a visitor without a sandbox sees, whichever page they opened. */
export function TryIt() {
	const start = useMutation(
		orpc.start.mutationOptions({
			onSuccess: () => queryClient.invalidateQueries(),
		}),
	);
	return (
		<Page name="Start" title="No event is lost while your server is down">
			<p>
				Mint saves every webhook before it sends it on, keeps trying until your
				app has it, and tells you when something needs you.
			</p>
			<Button disabled={start.isPending} onClick={() => start.mutate({})}>
				{start.isPending ? "Setting it up…" : "Try the demo"}
			</Button>
			<p className="text-sm text-neutral-600">
				No account. You get a private sandbox with its own Stripe address and
				two test apps. It is deleted after 30 days without use.
			</p>
			<Problem error={start.error} />
		</Page>
	);
}
