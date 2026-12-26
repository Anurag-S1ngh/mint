import { NORMAL } from "@mint/senders/timing";

import { duration } from "@/lib/format";

const [FIRST = 0] = NORMAL.retryAfter;
const LONGEST = NORMAL.retryAfter.at(-1) ?? 0;

const PROMISES = [
	[
		"Saved first",
		"Mint only tells the sender “got it” once the event is safely stored. If your app is down at that moment, nothing is lost.",
	],
	[
		`Retried for ${duration(NORMAL.giveUpAfter)}`,
		`The first retry comes after ${duration(FIRST)}. The waits grow to ${duration(LONGEST)}. When retries stop, the event stays saved and is marked as needing you.`,
	],
	[
		"Easy on a struggling app",
		`When different events keep failing, Mint pauses your app and tries it every ${duration(NORMAL.probeEvery)}. Once it works, the waiting events go out a few at a time.`,
	],
	[
		"Signed for your app",
		"Mint signs every delivery the way Stripe does, with a secret made for your app. The check you already have keeps working.",
	],
	[
		"No repeats from Stripe",
		"If Stripe sends the same event twice, Mint makes a note of it and doesn't send it to your app again.",
	],
	[
		"A report for every outage",
		"See which customers, orders and amounts were held up, and whether each one has arrived by now.",
	],
];

/** What Mint does, in words. */
export function Promises() {
	return (
		<section className="bg-cream-light">
			<h2 className="sr-only">What Mint does</h2>
			<ul className="mx-auto grid max-w-6xl gap-x-16 gap-y-12 px-5 py-20 md:grid-cols-2 md:gap-y-16 md:py-28 lg:gap-x-28">
				{PROMISES.map(([name, text]) => (
					<li key={name}>
						<h3 className="text-blue font-semibold">{name}</h3>
						<p className="text-soft mt-2 text-base leading-relaxed text-pretty">
							{text}
						</p>
					</li>
				))}
			</ul>
		</section>
	);
}
