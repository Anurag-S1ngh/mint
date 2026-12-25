import {
	type ComponentProps,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";

export function Button(props: ComponentProps<"button">) {
	return (
		<button
			type="button"
			className="min-h-11 rounded border border-neutral-400 px-4 hover:bg-neutral-100 disabled:opacity-50"
			{...props}
		/>
	);
}

/** Read out by screen readers when it appears. */
export function Problem({ error }: { error: Error | null }) {
	return error ? (
		<p role="alert" className="text-red-700">
			{error.message}
		</p>
	) : null;
}

let isFirstPage = true;

/** `title` is what matters most on the page, `name` is for the browser tab. */
export function Page(props: {
	title: ReactNode;
	name: string;
	children: ReactNode;
}) {
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		document.title = `${props.name} · Mint`;
	}, [props.name]);
	useEffect(() => {
		// After following a link, a screen reader starts at the new page's title.
		if (!isFirstPage) heading.current?.focus();
		isFirstPage = false;
	}, []);
	return (
		<div className="space-y-8">
			<h1
				ref={heading}
				tabIndex={-1}
				className="text-xl font-semibold break-words outline-none"
			>
				{props.title}
			</h1>
			{props.children}
		</div>
	);
}

export function Section(props: { title: string; children: ReactNode }) {
	return (
		<section className="space-y-3">
			<h2 className="font-semibold">{props.title}</h2>
			{props.children}
		</section>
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
			<span aria-live="polite">{state}</span>
		</Button>
	);
}
