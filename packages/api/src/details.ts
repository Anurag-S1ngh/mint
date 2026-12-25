/** What an event says about a customer, read from its body `e.body` in SQL. */

// Bytes that aren't plain text, and text that isn't JSON, simply say nothing.
const BODY =
	"iif(typeof(e.body) = 'text' AND json_valid(e.body), e.body, '{}')";
const field = (path: string) => `json_extract(${BODY}, '$.${path}')`;
/** The first one that is there: Stripe's objects each have their own name for it. */
const first = (...names: string[]) =>
	`coalesce(${names.map((name) => field(`data.object.${name}`)).join(", ")})`;

const TYPE = field("type");
const NAME = first(
	"customer_details.name",
	"billing_details.name",
	"customer_name",
);
const EMAIL = first(
	"customer_details.email",
	"billing_details.email",
	"customer_email",
	"receipt_email",
);
const ORDER = `coalesce(${field("data.object.client_reference_id")},
	${field("data.object.metadata.order_id")})`;
const AMOUNT = `iif(${TYPE} = 'charge.refunded',
	${field("data.object.amount_refunded")},
	${first("amount_total", "amount_paid", "amount")})`;

export const DETAILS = `${TYPE} AS type, ${NAME} AS name, ${EMAIL} AS email,
	${ORDER} AS order_number, ${AMOUNT} AS amount,
	${field("data.object.currency")} AS currency`;

export type Details = {
	type: string | null;
	name: string | null;
	email: string | null;
	order_number: string | null;
	/** In the currency's smallest unit. */
	amount: number | null;
	currency: string | null;
};

/** What a person can search: a customer, an order or an event ID. */
export const SEARCHABLE = `(coalesce(${NAME}, '') || char(10) ||
	coalesce(${EMAIL}, '') || char(10) || coalesce(${ORDER}, '') || char(10) ||
	coalesce(e.event_id, '') || char(10) || e.id)`;

/** Null unless this is a payment that went through. */
export const PAYING_CUSTOMER = `CASE
	WHEN ${TYPE} IN ('invoice.paid', 'charge.succeeded', 'payment_intent.succeeded')
		OR (${TYPE} = 'checkout.session.completed'
			AND ${field("data.object.payment_status")} = 'paid')
	THEN lower(coalesce(${EMAIL}, ${NAME})) END`;
