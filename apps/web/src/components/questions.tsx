import { NORMAL } from "@mint/senders/timing";
import { Plus } from "lucide-react";

import { duration } from "@/lib/format";
import { Heading } from "./basics";

const QUESTIONS = [
	[
		"Do I have to change my app?",
		"Hardly. Give Stripe your Mint address, add your app's address in Mint, and put the secret Mint makes for it in your app instead of the one from Stripe. Mint signs the way Stripe does, so your check stays the same.",
	],
	[
		"Can my app get the same event twice?",
		"Yes, sometimes. If your app's answer gets lost on the way, we can't know whether it got the event, so we send it again. It has the same event ID, so your app can skip IDs it has already handled.",
	],
	[
		"What if my app is down for longer than a day?",
		`We stop retrying an event after ${duration(NORMAL.giveUpAfter)} and mark it as needing you. It stays saved. Once your app works, choose the events and send them again.`,
	],
	[
		"Which senders does it work with?",
		"Stripe. There is also a test address that takes any JSON object, but those events only go to the test apps.",
	],
	[
		"What happens to my sandbox?",
		"It is private to your browser and needs no account. It is deleted after 30 days without use.",
	],
] as const;

export function Questions() {
	return (
		<section id="questions" className="mx-auto max-w-6xl px-5">
			<div className="border-line grid gap-8 border-t py-24 md:grid-cols-2 md:gap-16 md:py-36 lg:gap-20">
				<div className="[text-box:trim-start_cap_alphabetic]">
					<Heading>Questions and answers</Heading>
				</div>
				<div className="divide-line -mt-3 divide-y md:-mt-[1.35rem]">
					{QUESTIONS.map(([question, answer]) => (
						<details key={question} className="unfold group">
							<summary className="hover:text-blue flex min-h-14 cursor-pointer list-none items-center gap-4 py-3 text-base font-semibold [&::-webkit-details-marker]:hidden">
								<Plus
									aria-hidden="true"
									strokeWidth={2.5}
									className="text-blue size-5 shrink-0 transition-[rotate] duration-250 group-open:rotate-45"
								/>
								{question}
							</summary>
							<div className="min-h-0 overflow-hidden">
								<p className="text-soft pb-6 pl-9 text-base leading-relaxed text-pretty">
									{answer}
								</p>
							</div>
						</details>
					))}
				</div>
			</div>
		</section>
	);
}
