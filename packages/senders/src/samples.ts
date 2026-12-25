type Customer = { name: string | null; email: string | null } | null;

const CUSTOMERS: readonly (readonly [string, string])[] = [
	["Zoë Martin", "zoe.martin@example.com"],
	["Aarav Mehta", "aarav.mehta@example.com"],
	["Siobhán O'Brien", "siobhan@example.com"],
	["김민준", "minjun.kim@example.com"],
	["Li Wei", "liwei@example.com"],
	["Fatima al-Sayed", "fatima@example.com"],
	["Grace Okafor", "grace.okafor@example.com"],
	["Lukas Schneider", "l.schneider@example.com"],
	["Priya Nair", "priya+shop@example.com"],
	["Tomás Herrera", "tomas@example.com"],
	["Ingrid Sørensen", "ingrid@example.com"],
	["Hiroshi Tanaka", "tanaka@example.com"],
	["Amelia Clarke", "amelia.clarke@example.com"],
	["Oleksandr Bondarenko", "o.bondarenko@example.com"],
	["נועה לוי", "noa@example.com"],
	["Chloé Dubois", "chloe@example.com"],
	["Samuel Adeyemi", "sam.adeyemi@example.com"],
	["Marta Kowalska", "marta@example.com"],
	["Noah Williams", "noah.w@example.com"],
	["Yasmin Haddad", "yasmin@example.com"],
];

const PRODUCTS = [
	["Oak desk lamp", 6900],
	["Linen apron", 3450],
	["Stoneware mug, set of 4", 4200],
	["Wool blanket", 11900],
	["Beeswax candle", 1250],
	["Cast iron pan", 8495],
	["Cotton tea towel", 899],
] as const;

/** Yen have no smaller unit, so 1200 is ¥1,200 and not ¥12. */
const CURRENCIES = ["eur", "eur", "eur", "usd", "gbp", "jpy"] as const;

/** What real stores send too, and what a page easily gets wrong. */
const MESSY = [
	"no_name",
	"no_customer",
	"long_name",
	"no_order_number",
	"free",
	"very_long",
] as const;

/** Every sixth or so is messy. */
const CLEAN_FOR_EACH_MESSY = 5;

/**
 * A made-up Stripe event of a small store. The same ID always gives the same
 * event, so a test can ask for a certain one.
 */
export function sampleEvent(
	now: number,
	id = crypto.randomUUID().replaceAll("-", ""),
) {
	const number = (from: number) =>
		Number.parseInt(id.slice(from, from + 5), 16);
	const from = <T>(list: readonly T[], at: number) =>
		list[number(at) % list.length] as T;
	const messy =
		MESSY[number(0) % (MESSY.length * (CLEAN_FOR_EACH_MESSY + 1))] ?? null;

	const [name, email] = from(CUSTOMERS, 5);
	const customer: Customer =
		messy === "no_customer"
			? null
			: {
					name:
						messy === "no_name"
							? null
							: messy === "long_name"
								? "María de los Ángeles Fernández de la Vega y Montenegro-Castellanos, Atelier & Sons International Trading Ltd."
								: name,
					email,
				};
	const items = Array.from(
		{ length: messy === "very_long" ? 400 : 1 + (number(10) % 4) },
		(_, line) => {
			const [product, price] = PRODUCTS[
				(number(12) + line) % PRODUCTS.length
			] as (typeof PRODUCTS)[number];
			const quantity = 1 + ((number(14) + line) % 3);
			return { description: product, quantity, amount: price * quantity };
		},
	);
	const total =
		messy === "free" ? 0 : items.reduce((sum, item) => sum + item.amount, 0);
	const order =
		messy === "no_order_number"
			? null
			: `order_${10_000 + (number(18) % 90_000)}`;
	const shared = {
		currency: from(CURRENCIES, 20),
		metadata: order ? { order_id: order } : {},
	};
	const checkout = {
		type: "checkout.session.completed",
		object: {
			id: `cs_test_${id}`,
			object: "checkout.session",
			amount_total: total,
			payment_status: messy === "free" ? "no_payment_required" : "paid",
			client_reference_id: order,
			customer_details: customer,
			line_items: { object: "list", data: items },
			...shared,
		},
	};
	const charge = {
		object: "charge",
		amount: total,
		billing_details: customer ?? { name: null, email: null },
		...shared,
	};
	const others = [
		{
			type: "charge.refunded",
			object: { ...charge, id: `ch_${id}`, amount_refunded: total },
		},
		{
			type: "charge.failed",
			object: {
				...charge,
				id: `ch_${id}`,
				failure_message: "Your card has insufficient funds.",
			},
		},
	];
	// Most are paid orders. The messy ones always are, so each one shows up.
	const { type, object } = (!messy && others[number(24) % 14]) || checkout;
	return {
		id: `evt_test_${id}`,
		object: "event",
		created: Math.floor(now / 1000),
		livemode: false,
		type,
		data: { object },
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
