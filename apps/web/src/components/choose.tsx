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
			<div className="flex items-center gap-2 text-sm">
				<Select.Label className="w-14 sm:w-auto">{props.label}</Select.Label>
				<Select.Trigger className="field group hover:border-ink data-popup-open:border-blue flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left transition-colors select-none">
					<Select.Value className="truncate" />
					<Select.Icon className="text-soft transition-transform duration-200 group-data-popup-open:rotate-180">
						<ChevronDown aria-hidden="true" className="size-4" />
					</Select.Icon>
				</Select.Trigger>
			</div>
			<Select.Portal>
				<Select.Positioner
					alignItemWithTrigger={false}
					sideOffset={6}
					className="z-20 outline-none"
				>
					<Select.Popup className="shadow-soft border-line max-h-(--available-height) w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-[20px] border bg-white p-1.5 transition-[scale,opacity] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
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
