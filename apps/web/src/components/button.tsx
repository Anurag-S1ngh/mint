import type { ComponentProps } from "react";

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
