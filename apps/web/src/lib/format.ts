import { useEffect, useState } from "react";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const capital = (text: string) =>
	(text[0]?.toUpperCase() ?? "") + text.slice(1);

/** Such as "1 event" and "1,200 events". */
export function count(number: number, one: string, many = `${one}s`) {
	return `${number.toLocaleString()} ${number === 1 ? one : many}`;
}

export function duration(ms: number) {
	if (ms < MINUTE) return count(Math.max(1, Math.round(ms / SECOND)), "second");
	if (ms < HOUR) return count(Math.floor(ms / MINUTE), "minute");
	if (ms === DAY) return "24 hours";
	if (ms >= 2 * DAY) return count(Math.floor(ms / DAY), "day");
	const hours = count(Math.floor(ms / HOUR), "hour");
	const minutes = Math.floor((ms % HOUR) / MINUTE);
	return minutes ? `${hours} ${count(minutes, "minute")}` : hours;
}

/** How long ago, in one unit and without seconds: it is read at a glance. */
export function ago(ms: number) {
	if (ms < MINUTE) return "just now";
	if (ms < HOUR) return `${count(Math.floor(ms / MINUTE), "minute")} ago`;
	if (ms < DAY) return `${count(Math.floor(ms / HOUR), "hour")} ago`;
	return `${count(Math.floor(ms / DAY), "day")} ago`;
}

/** The time, with the day unless it is today, and the year if it isn't this one. */
export function time(at: number, exact = false) {
	const date = new Date(at);
	const now = new Date();
	const today = date.toDateString() === now.toDateString();
	const thisYear = date.getFullYear() === now.getFullYear();
	return date.toLocaleString(undefined, {
		...(today ? {} : { day: "numeric", month: "short" }),
		...(thisYear ? {} : { year: "numeric" }),
		...(exact ? { fractionalSecondDigits: 3 } : {}),
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	});
}

/** Such as "25 Dec", or nothing for today. */
export function otherDay(at: number) {
	const date = new Date(at);
	return date.toDateString() === new Date().toDateString()
		? null
		: date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** The time alone, for lists that already say which day it was. */
export function clock(at: number) {
	return new Date(at).toLocaleTimeString(undefined, {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	});
}

export function day(at: number, now: number) {
	const date = new Date(at);
	const today = new Date(now);
	const yesterday = new Date(now);
	yesterday.setDate(today.getDate() - 1);
	if (date.toDateString() === today.toDateString()) return "Today";
	if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
	return date.toLocaleDateString(undefined, {
		weekday: "long",
		day: "numeric",
		month: "long",
		...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
	});
}

/** Stripe counts in the smallest unit: cents, but whole yen. */
export function money(amount: number | null, currency: string | null) {
	if (typeof amount !== "number") return null;
	try {
		const format = new Intl.NumberFormat(undefined, {
			style: "currency",
			currency: currency ?? "",
		});
		const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
		return format.format(amount / 10 ** digits);
	} catch {
		// Not a currency we know, so we show it as it came.
		return `${amount} ${currency ?? ""}`.trim();
	}
}

const TYPES: Record<string, string> = {
	"checkout.session.completed": "Order",
	"charge.refunded": "Refund",
	"charge.failed": "Failed payment",
	"invoice.paid": "Paid invoice",
};

export function kind(type: unknown) {
	return typeof type === "string" ? (TYPES[type] ?? type) : "Event";
}

export function size(bytes: number) {
	return bytes < 1000 ? `${bytes} bytes` : `${Math.round(bytes / 1000)} KB`;
}

/** Shows the page again every second, for times that count. */
export function useNow() {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), SECOND);
		return () => clearInterval(timer);
	}, []);
	return now;
}
