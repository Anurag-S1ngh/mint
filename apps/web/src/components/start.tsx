import { useMutation } from "@tanstack/react-query";

import { orpc, queryClient } from "@/lib/orpc";
import { Affected } from "./affected";
import { Problem, Title } from "./basics";
import { Steps } from "./steps";

/** What a visitor without a sandbox sees, whichever page they opened. */
export function Start() {
	return (
		<main>
			<Hero />
			<Affected />
			<Steps />
		</main>
	);
}

function Hero() {
	const start = useMutation(
		orpc.start.mutationOptions({
			onSuccess: () => queryClient.invalidateQueries(),
		}),
	);
	return (
		<section className="slats relative isolate flex min-h-[max(38rem,calc(100svh-4rem))] flex-col text-white">
			<p className="py-5 text-center text-xl font-bold tracking-tight">Mint</p>
			<div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-5 pb-16 text-center md:max-w-3xl md:pb-24">
				<Title
					name="Start"
					className="text-[2.5rem] leading-[1.08] font-semibold tracking-tight text-balance lg:text-6xl"
				>
					No event is lost while your server is down
				</Title>
				<p className="mt-6 max-w-xl text-lg text-pretty">
					Mint saves every webhook before it sends it on, keeps trying until
					your app has it, and tells you when something needs you.
				</p>
				<button
					type="button"
					disabled={start.isPending}
					onClick={() => start.mutate({})}
					className="mt-8 min-h-12 rounded-md bg-white px-7 text-base font-semibold text-[#17171c] outline-offset-4 hover:bg-white/90 focus-visible:outline-white disabled:opacity-70"
				>
					{start.isPending ? "Setting it up…" : "Try the demo"}
				</button>
				<div className="my-4 space-y-2">
					<Problem error={start.error} />
					<p className="max-w-md text-sm text-pretty">
						No account. You get a private sandbox with its own Stripe address
						and two test apps. It is deleted after 30 days without use.
					</p>
				</div>
			</div>
		</section>
	);
}
