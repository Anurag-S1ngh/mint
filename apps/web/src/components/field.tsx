import { Check } from "lucide-react";
import type { ComponentProps, FormEvent, ReactNode } from "react";

import { Button } from "./basics";

type InputProps = Omit<ComponentProps<"input">, "onChange"> & {
	label: string;
	hint: string;
	onChange: (value: string) => void;
};

/** One line to fill in. The browser checks the pattern. */
export function Input({ label, hint, onChange, ...input }: InputProps) {
	return (
		<label className="block">
			<span className="font-medium">{label}</span>
			<span className="text-soft mt-1 block text-sm">{hint}</span>
			<input
				required
				type="text"
				title=""
				autoComplete="off"
				autoCapitalize="off"
				spellCheck={false}
				className="field mt-2 w-full font-mono text-base"
				onChange={(event) => onChange(event.target.value)}
				{...input}
			/>
		</label>
	);
}

/** The browser's own checkbox, drawn by us, with its label. */
export function Checkbox({
	children,
	className = "flex min-h-11 items-center gap-2",
	...input
}: Omit<ComponentProps<"input">, "type">) {
	return (
		<label className={className}>
			<span className="relative flex size-5 shrink-0">
				<input
					type="checkbox"
					className="peer checked:border-blue checked:bg-blue enabled:hover:border-blue size-full appearance-none rounded-[7px] border-[1.5px] border-[#8a8785] bg-white transition-colors enabled:cursor-pointer disabled:opacity-40"
					{...input}
				/>
				<Check
					aria-hidden="true"
					strokeWidth={3.5}
					className="pointer-events-none absolute inset-0 m-auto size-3.5 scale-50 text-white opacity-0 transition-[scale,opacity] duration-200 ease-(--ease-spring) peer-checked:scale-100 peer-checked:opacity-100"
				/>
			</span>
			{children}
		</label>
	);
}

/** Inputs with their button. */
export function Form(props: {
	button: string;
	disabled: boolean;
	onSubmit: () => void;
	children: ReactNode;
}) {
	const submit = (event: FormEvent) => {
		event.preventDefault();
		props.onSubmit();
	};
	return (
		<form onSubmit={submit} className="space-y-5">
			{props.children}
			<Button type="submit" disabled={props.disabled}>
				{props.button}
			</Button>
		</form>
	);
}
