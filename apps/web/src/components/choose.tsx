import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

/** One of a few options, or any. */
export function Choose(props: {
	label: string;
	value: string | undefined;
	options: [value: string, name: string][];
	onChange: (value: string | undefined) => void;
}) {
	const items = [
		{ value: null, label: "Any" },
		...props.options.map(([value, label]) => ({ value, label })),
	];
	return (
		<Select.Root
			items={items}
			value={props.value ?? null}
			onValueChange={(value) => props.onChange(value ?? undefined)}
			modal={false}
		>
			<div className="flex flex-col gap-1.5 text-sm sm:flex-row sm:items-center sm:gap-2">
				<Select.Label>{props.label}</Select.Label>
				<Select.Trigger className="field group hover:border-ink data-popup-open:border-blue flex min-w-0 cursor-pointer items-center justify-between gap-0.5 text-left transition-colors select-none max-sm:pr-2 max-sm:pl-2.5 max-sm:text-sm sm:flex-1 sm:gap-2">
					<Select.Value className="truncate" />
					<Select.Icon className="text-soft transition-transform duration-200 group-data-popup-open:rotate-180">
						<ChevronDown aria-hidden="true" className="size-3.5 sm:size-4" />
					</Select.Icon>
				</Select.Trigger>
			</div>
			<Select.Portal>
				<Select.Positioner
					alignItemWithTrigger={false}
					align="start"
					sideOffset={6}
					className="z-20 outline-none"
				>
					<Select.Popup className="shadow-soft border-line max-h-(--available-height) w-max min-w-[max(12rem,var(--anchor-width))] origin-(--transform-origin) overflow-y-auto rounded-[20px] border bg-white p-1.5 transition-[scale,opacity] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
						{items.map(({ value, label }) => (
							<Select.Item
								key={value}
								value={value}
								className="data-highlighted:bg-cream flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3 outline-none select-none data-selected:font-medium sm:min-h-10"
							>
								<Select.ItemText className="min-w-0 break-words">
									{label}
								</Select.ItemText>
								<Select.ItemIndicator className="text-blue">
									<Check
										aria-hidden="true"
										strokeWidth={2.5}
										className="size-4"
									/>
								</Select.ItemIndicator>
							</Select.Item>
						))}
					</Select.Popup>
				</Select.Positioner>
			</Select.Portal>
		</Select.Root>
	);
}
