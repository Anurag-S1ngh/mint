import { Check } from "lucide-react";
import {
	type ComponentProps,
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";

/** `primary` is for the one thing to do on a page. */
export function Button({
	primary,
	...props
}: ComponentProps<"button"> & { primary?: boolean }) {
	return (
		<button
			type="button"
			// Not inline: Safari drops the space above one when its text changes.
			className={`pill flex w-fit disabled:opacity-50 ${primary ? "pill-dark" : "pill-cream in-[.panel]:hover:bg-cream-dark in-[.panel]:bg-white"}`}
			{...props}
		/>
	);
}

/** Read out by screen readers when it appears. */
export function Problem({ error }: { error: Error | null }) {
	return error ? (
		<p role="alert" className="font-medium">
			{error.message}
		</p>
	) : null;
}

let isFirstPage = true;

/** What the browser tab says before the name of the page. */
export const TabNote = createContext("");

/** What matters most on a page. `name` is for the browser tab. */
export function Title(props: {
	name: string;
	className: string;
	children: ReactNode;
}) {
	const heading = useRef<HTMLHeadingElement>(null);
	const note = useContext(TabNote);
	useEffect(() => {
		document.title = `${note}${props.name} · Mint`;
	}, [note, props.name]);
	useEffect(() => {
		// After following a link, a screen reader starts at the new page's title.
		if (!isFirstPage) heading.current?.focus();
		isFirstPage = false;
	}, []);
	return (
		<h1
			ref={heading}
			tabIndex={-1}
			className={`break-words outline-none ${props.className}`}
		>
			{props.children}
		</h1>
	);
}

/** Opens a part of the start page. The last one is big, and white on blue. */
export function Heading(props: {
	children: string;
	isLast?: boolean;
	/** On one line, where a laptop has the room. */
	isWide?: boolean;
}) {
	return (
		<h2
			className={`leading-[1.08] font-semibold tracking-[-0.045em] text-balance ${props.isLast ? "text-[2.625rem] text-white md:text-[3.75rem] xl:text-[4.5rem]" : "text-night max-w-xl text-[2.25rem] md:text-[3.25rem]"} ${props.isWide ? "lg:max-w-none" : ""}`}
		>
			{props.children}
		</h2>
	);
}

/** The size of the one sentence a page opens with. */
export const HEADLINE =
	"heading max-w-3xl text-[1.75rem] font-bold leading-[1.15] text-balance sm:text-[2.75rem] sm:leading-[1.1]";

/** The one word that opens a page of the menu. */
const PAGE_NAME =
	"heading text-[2.75rem] font-bold leading-[1.1] sm:text-[4rem] sm:leading-none";

/** The room between the parts of a page. */
export const PARTS = "space-y-18 sm:space-y-24";

export function Page(props: {
	title: ReactNode;
	name: string;
	/** What the page is about, when the title only says how it is doing. */
	above?: string;
	/** What else there is to say, right under the title. */
	below?: ReactNode;
	/** The title is only the name of the page: bigger, with more room around it. */
	isPageName?: boolean;
	children: ReactNode;
}) {
	return (
		<div
			// As much room above it as below, also when it comes after the banner.
			className={`${PARTS} ${props.isPageName ? "pt-2 sm:pt-6 [p+&]:pt-0 sm:[p+&]:pt-8" : ""}`}
		>
			<div
				className={`mb-10 space-y-3 ${props.isPageName ? "sm:mb-18" : "sm:mb-12"}`}
			>
				{props.above && (
					<p dir="auto" className="text-soft break-words">
						{props.above}
					</p>
				)}
				<Title
					name={props.name}
					className={props.isPageName ? PAGE_NAME : HEADLINE}
				>
					{props.title}
				</Title>
				{props.below && (
					<div className="max-w-3xl space-y-1.5 pt-1 text-pretty">
						{props.below}
					</div>
				)}
			</div>
			{props.children}
		</div>
	);
}

export function Section(props: { title: string; children: ReactNode }) {
	return (
		<section>
			<h2 className="heading mb-5 text-xl sm:mb-6">{props.title}</h2>
			<div className="space-y-4">{props.children}</div>
		</section>
	);
}

/**
 * A part of a long page: what it is for on the left, what to do on the right.
 * The line above it is in the middle of the room, also after a Section.
 */
export function Setting(props: {
	title: string;
	about: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="border-line mb-9 grid gap-6 border-t pt-9 last:mb-0 sm:mb-12 sm:pt-12 md:grid-cols-[2fr_3fr] md:gap-16 [section:not(.border-t)+&]:-mt-9 sm:[section:not(.border-t)+&]:-mt-12">
			<div className="max-w-md space-y-3 [text-box:trim-start_cap_alphabetic]">
				<h2 className="heading text-xl">{props.title}</h2>
				<div className="text-soft space-y-2 text-sm">{props.about}</div>
			</div>
			<div className="min-w-0 space-y-5 [text-box:trim-start_cap_alphabetic] [&>:has(+:empty:last-child)]:mb-0">
				{props.children}
			</div>
		</section>
	);
}

/** Something to copy by hand or with its button: an address, a secret, a command. */
export function Code({ children }: { children: string }) {
	return (
		<pre className="panel px-4 py-3 font-mono text-sm break-all whitespace-pre-wrap select-all">
			{children}
		</pre>
	);
}

export function Copy({
	text,
	label = "Copy",
}: {
	text: string;
	label?: string;
}) {
	const [state, setState] = useState(label);
	return (
		<Button
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(text);
					setState("Copied");
				} catch {
					setState("Couldn't copy. Select it instead.");
				}
				setTimeout(() => setState(label), 2000);
			}}
		>
			{state === "Copied" && (
				<Check
					aria-hidden="true"
					strokeWidth={3}
					className="ticking text-blue -ml-1 size-4 shrink-0"
				/>
			)}
			<span aria-live="polite">{state}</span>
		</Button>
	);
}
