import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { Button, HEADLINE, Problem, Title } from "@/components/basics";
import { Icon } from "@/components/icon";
import { orpc, queryClient } from "@/lib/orpc";

export const Route = createFileRoute("/open")({ component: OpenLink });

/**
 * A private link. Its key is after the "#", which browsers never send to a
 * server, so it can't end up in a log.
 */
function OpenLink() {
	const navigate = useNavigate();
	const { mutate, data, error, isPending } = useMutation(
		orpc.open.mutationOptions({
			onSuccess: async ({ opened }) => {
				if (!opened) return;
				queryClient.clear();
				// Also takes the key out of the address bar and the history.
				await navigate({ to: "/", replace: true });
			},
		}),
	);
	const open = (leaveCurrent: boolean) =>
		mutate({ key: window.location.hash.slice(1), leaveCurrent });

	// biome-ignore lint/correctness/useExhaustiveDependencies: once, on arrival
	useEffect(() => open(false), []);

	if (error) {
		return (
			<>
				<Problem error={error} />
				<a className="link inline-flex min-h-11 items-center" href="/">
					Go to the start
				</a>
			</>
		);
	}
	if (data?.opened === false) {
		return (
			<section className="space-y-6 pt-10">
				<Title name="Open a sandbox" className={HEADLINE}>
					This link opens another sandbox.
				</Title>
				<p className="max-w-2xl">
					This browser already has one, and you can only get back to it with its
					own private link.
				</p>
				<div className="flex flex-wrap gap-2">
					<Button primary disabled={isPending} onClick={() => open(true)}>
						<Icon name="arrow" />
						Open the other sandbox
					</Button>
					<Button onClick={() => navigate({ to: "/", replace: true })}>
						Keep the one I have
					</Button>
				</div>
			</section>
		);
	}
	return <p>Opening the sandbox…</p>;
}
