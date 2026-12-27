import { Select } from "@base-ui/react/select";
import { Check, ChevronDown, X } from "lucide-react";
import { type ReactNode, useRef } from "react";

type Option = [value: string, name: string, dot?: ReactNode];

/**
 * One of a few options, or any, as a small pill. Its menu opens below it, and
 * from the bottom of the screen on a phone.
 */
export function Choose(props: {
	label: string;
	/** What it says when nothing is chosen. */
	any: string;
	value: string | undefined;
	options: Option[];
	onChange: (value: string | undefined) => void;
}) {
	const { label, any, value, options, onChange } = props;
	const trigger = useRef<HTMLButtonElement>(null);
	const isChosen = value !== undefined;
	const name = isChosen
		? (options.find(([one]) => one === value)?.[1] ?? label)
		: any;
	const items: { value: string | null; label: string; dot?: ReactNode }[] = [
		{ value: null, label: any },
		...options.map(([value, label, dot]) => ({ value, label, dot })),
	];
	return (
		<Select.Root
			items={items}
			value={value ?? null}
			onValueChange={(value) => onChange(value ?? undefined)}
			modal={false}
		>
			{/* As high as a finger needs. What shows is a little lower. */}
			<div
				className={`relative isolate flex h-11 shrink-0 text-sm font-medium before:absolute before:inset-x-0 before:inset-y-1 before:-z-1 before:rounded-full before:transition-colors before:duration-150 ${isChosen ? "text-blue-dark before:bg-blue-light/40 hover:before:bg-blue-light/55" : "before:bg-cream hover:before:bg-cream-dark has-data-popup-open:before:bg-cream-dark"}`}
			>
				<Select.Label className="sr-only">{label}</Select.Label>
				<Select.Trigger
					ref={trigger}
					className={`group before:outline-blue flex cursor-pointer items-center gap-1.5 pl-3.5 whitespace-nowrap outline-none select-none before:absolute before:inset-x-0 before:inset-y-1 before:rounded-full before:outline-offset-2 focus-visible:before:outline-2 ${isChosen ? "pr-9" : "pr-3"}`}
				>
					<Select.Value className="max-w-52 truncate">
						{() => name}
					</Select.Value>
					{!isChosen && (
						<Select.Icon className="text-soft transition-transform duration-200 group-data-popup-open:rotate-180">
							<ChevronDown aria-hidden="true" className="size-4" />
						</Select.Icon>
					)}
				</Select.Trigger>
				{isChosen && (
					<button
						type="button"
						aria-label={`Remove filter: ${name}`}
						className="group absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center outline-none"
						onClick={() => {
							// This button goes away.
							trigger.current?.focus();
							onChange(undefined);
						}}
					>
						<span className="group-hover:bg-blue-light/70 group-focus-visible:outline-blue grid size-5.5 place-items-center rounded-full transition-colors duration-150 group-focus-visible:outline-2">
							<X aria-hidden="true" strokeWidth={2.5} className="size-3.5" />
						</span>
					</button>
				)}
			</div>
			<Select.Portal>
				<Select.Backdrop className="fixed inset-0 z-20 touch-none bg-black/25 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 sm:hidden" />
				<Select.Positioner
					alignItemWithTrigger={false}
					align="start"
					sideOffset={4}
					collisionPadding={8}
					className="z-20 outline-none max-sm:fixed! max-sm:inset-[auto_0_0]! max-sm:w-full! max-sm:transform-none!"
				>
					<Select.Popup className="sm:shadow-soft sm:border-line flex flex-col bg-white p-1.5 outline-none max-sm:max-h-[75dvh] max-sm:rounded-t-3xl max-sm:px-3 max-sm:pt-2.5 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:transition-[translate] max-sm:duration-250 max-sm:ease-[cubic-bezier(0.2,0.8,0.2,1)] max-sm:data-ending-style:translate-y-full max-sm:data-starting-style:translate-y-full sm:max-h-(--available-height) sm:w-max sm:max-w-80 sm:min-w-48 sm:origin-(--transform-origin) sm:rounded-[20px] sm:border sm:transition-[scale,opacity] sm:duration-150 sm:data-ending-style:scale-95 sm:data-ending-style:opacity-0 sm:data-starting-style:scale-95 sm:data-starting-style:opacity-0">
						<div aria-hidden="true" className="shrink-0 sm:hidden">
							<div className="bg-cream-dark mx-auto h-1 w-9 rounded-full" />
							<p className="heading px-3 pt-3 pb-2 text-xl">{label}</p>
						</div>
						<Select.List className="min-h-0 overflow-y-auto overscroll-contain outline-none">
							{items.map(({ value, label, dot }) => (
								<Select.Item
									key={value}
									value={value}
									className="data-highlighted:bg-cream flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[14px] px-3 outline-none select-none data-selected:font-medium sm:min-h-10"
								>
									{dot}
									<Select.ItemText className="min-w-0 break-words">
										{label}
									</Select.ItemText>
									<Select.ItemIndicator className="text-blue ml-auto pl-3">
										<Check
											aria-hidden="true"
											strokeWidth={2.5}
											className="size-4"
										/>
									</Select.ItemIndicator>
								</Select.Item>
							))}
						</Select.List>
					</Select.Popup>
				</Select.Positioner>
			</Select.Portal>
		</Select.Root>
	);
}
