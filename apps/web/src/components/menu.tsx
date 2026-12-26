import { Popover } from "@base-ui/react/popover";
import { Link, useLocation } from "@tanstack/react-router";
import { Menu as Lines, X } from "lucide-react";
import { useRef, useState } from "react";

type Pages = readonly (readonly [to: string, name: string])[];

/** The pages behind one button, for a phone or tablet. */
export function Menu({ pages }: { pages: Pages }) {
	const { pathname } = useLocation();
	const [open, setOpen] = useState(false);
	const isLeaving = useRef(false);
	const pick = (to: string) => {
		isLeaving.current = to !== pathname;
		setOpen(false);
	};
	return (
		<Popover.Root
			// A tap outside only closes it, and never presses what is there.
			modal
			open={open}
			onOpenChange={(isOpen) => {
				isLeaving.current = false;
				setOpen(isOpen);
			}}
		>
			<Popover.Trigger
				aria-label="Menu"
				className="pill pill-cream group size-11 px-0 lg:hidden"
			>
				<span aria-hidden="true" className="relative size-5">
					<Lines
						strokeWidth={2.25}
						className="absolute inset-0 size-5 transition duration-200 group-data-popup-open:rotate-90 group-data-popup-open:opacity-0"
					/>
					<X
						strokeWidth={2.25}
						className="absolute inset-0 size-5 -rotate-90 opacity-0 transition duration-200 group-data-popup-open:rotate-0 group-data-popup-open:opacity-100"
					/>
				</span>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner
					align="end"
					sideOffset={8}
					collisionPadding={16}
					className="z-20 lg:hidden"
				>
					<Popover.Popup
						aria-label="Pages"
						// Another page puts the focus on its title.
						finalFocus={() => !isLeaving.current}
						className="shadow-soft border-line w-60 origin-(--transform-origin) rounded-[20px] border bg-white p-2 transition-[scale,opacity] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
					>
						<ul>
							{pages.map(([to, name]) => (
								<li key={to}>
									<Link
										to={to}
										preload="viewport"
										activeOptions={{ exact: to === "/", includeSearch: false }}
										activeProps={{ className: "text-blue" }}
										className="hover:bg-cream active:bg-cream flex min-h-14 items-center rounded-[14px] px-4 text-lg font-medium"
										onClick={() => pick(to)}
									>
										{name}
									</Link>
								</li>
							))}
							<li className="p-2">
								<Link
									to="/test"
									preload="viewport"
									activeProps={{ className: "bg-blue text-white" }}
									inactiveProps={{ className: "pill-dark" }}
									className="pill min-h-12 w-full text-base"
									onClick={() => pick("/test")}
								>
									Test bench
								</Link>
							</li>
						</ul>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
