import { Tooltip } from "@base-ui/react/tooltip";
import type { ComponentProps } from "react";

type Text = { name: string; status: string };
type Handle = Tooltip.Handle<Text>;

/** One tooltip that many things on a page share. */
export const makeHint = () => Tooltip.createHandle<Text>();

/** Something with a tooltip. `render` is what it is. */
export function Hinted(props: {
	hint: Handle;
	text: Text;
	render: ComponentProps<typeof Tooltip.Trigger>["render"];
}) {
	return (
		<Tooltip.Trigger
			handle={props.hint}
			payload={props.text}
			delay={80}
			render={props.render}
		/>
	);
}

export function Hint({ hint }: { hint: Handle }) {
	return (
		<Tooltip.Root handle={hint}>
			{({ payload }) => (
				<Tooltip.Portal>
					<Tooltip.Positioner
						sideOffset={8}
						collisionPadding={12}
						className="z-20"
					>
						<Tooltip.Popup className="bg-cream-dark text-ink shadow-soft max-w-72 origin-(--transform-origin) rounded-2xl px-3.5 py-2 text-sm break-words transition-[scale,opacity] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-95 data-starting-style:opacity-0">
							<p dir="auto" className="line-clamp-2 font-medium">
								{payload?.name}
							</p>
							<p className="text-soft">{payload?.status}</p>
						</Tooltip.Popup>
					</Tooltip.Positioner>
				</Tooltip.Portal>
			)}
		</Tooltip.Root>
	);
}
