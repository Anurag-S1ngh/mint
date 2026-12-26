import { useMutation } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";

import { orpc, queryClient } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";

/** Starts a sandbox. All buttons on the start page share one. */
export function useDemo() {
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { data } = useOverview();
	const start = useMutation(
		orpc.start.mutationOptions({
			onSuccess: async () => {
				await queryClient.invalidateQueries();
				// Any other address shows its own page once there is a sandbox.
				if (pathname === "/start") await navigate({ to: "/" });
			},
		}),
	);
	return {
		isReady: Boolean(data),
		isPending: start.isPending,
		error: start.error,
		start: () => start.mutate({}),
	};
}

export type Demo = ReturnType<typeof useDemo>;

/** Into the demo: a new sandbox, or the one this browser has. */
export function DemoButton(props: { demo: Demo; className: string }) {
	const { demo, className } = props;
	if (demo.isReady) {
		return (
			<Link to="/" className={className}>
				Open your sandbox
			</Link>
		);
	}
	return (
		<button
			type="button"
			disabled={demo.isPending}
			onClick={demo.start}
			className={`${className} disabled:opacity-70`}
		>
			{demo.isPending ? "Setting it up…" : "Try the demo"}
		</button>
	);
}
