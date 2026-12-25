import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { Button, Copy, Page, Problem, Section } from "@/components/basics";
import { orpc } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";

export const Route = createFileRoute("/setup")({ component: Setup });

function Setup() {
	const { data } = useOverview();
	return (
		<Page name="Setup" title="Setup">
			{data?.stripe.address && (
				<Section title="Your Stripe address">
					<p className="font-mono text-sm break-all">{data.stripe.address}</p>
					<Copy text={data.stripe.address} />
					{data.stripe.secret && (
						<p className="font-mono text-sm break-all">
							Signing secret: {data.stripe.secret}
						</p>
					)}
				</Section>
			)}
			<PrivateLink />
		</Page>
	);
}

function PrivateLink() {
	const make = useMutation(orpc.makeLink.mutationOptions());
	const address =
		make.data && `${window.location.origin}/open#${make.data.key}`;
	return (
		<Section title="Open this sandbox on your phone">
			<p className="text-sm">
				Anyone with the private link can see and change this sandbox. Making a
				new link turns off the old one. Devices that already opened it stay in.
			</p>
			{address && (
				<p className="font-mono text-sm break-all select-all">{address}</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button disabled={make.isPending} onClick={() => make.mutate({})}>
					{address ? "Make a new link" : "Make a private link"}
				</Button>
				{address && <Copy key={address} text={address} />}
			</div>
			<Problem error={make.error} />
		</Section>
	);
}
