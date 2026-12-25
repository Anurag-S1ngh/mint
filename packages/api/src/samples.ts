const CUSTOMERS = [
	["Zoë Martin", "zoe@example.com"],
	["Aarav Mehta", "aarav@example.com"],
	["Siobhán O'Brien", "siobhan@example.com"],
	["김민준", "minjun@example.com"],
	["María-José Fernández de la Vega", "mj@example.com"],
	["Li", "li@example.com"],
] as const;

/** A made-up Stripe event for a paid order, in Stripe's own shape. */
export function sampleEvent(now: number) {
	const id = crypto.randomUUID().replaceAll("-", "");
	const pick = Number.parseInt(id.slice(0, 6), 16);
	const [name, email] = CUSTOMERS[pick % CUSTOMERS.length] ?? CUSTOMERS[0];
	return {
		id: `evt_test_${id}`,
		object: "event",
		created: Math.floor(now / 1000),
		livemode: false,
		type: "checkout.session.completed",
		data: {
			object: {
				id: `cs_test_${id}`,
				object: "checkout.session",
				amount_total: 499 + (pick % 20_000),
				currency: "eur",
				payment_status: "paid",
				client_reference_id: `order_${1000 + (pick % 9000)}`,
				customer_details: { name, email },
			},
		},
	};
}

/** Signs it as Stripe would: https://docs.stripe.com/webhooks#verify-manually */
export async function stripeSignature(
	body: string,
	secret: string,
	now: number,
) {
	const timestamp = Math.floor(now / 1000);
	const key = await crypto.subtle.importKey(
		"raw",
		Buffer.from(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const signature = await crypto.subtle.sign(
		"HMAC",
		key,
		Buffer.from(`${timestamp}.${body}`),
	);
	return `t=${timestamp},v1=${Buffer.from(signature).toString("hex")}`;
}
