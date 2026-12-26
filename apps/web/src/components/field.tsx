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
			<span className="text-soft block text-sm">{hint}</span>
			<input
				required
				type="text"
				title={hint}
				autoComplete="off"
				autoCapitalize="off"
				spellCheck={false}
				className="field mt-1 w-full font-mono text-base"
				onChange={(event) => onChange(event.target.value)}
				{...input}
			/>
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
		<form onSubmit={submit} className="space-y-3">
			{props.children}
			<Button type="submit" disabled={props.disabled}>
				{props.button}
			</Button>
		</form>
	);
}
