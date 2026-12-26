import {
	createRootRoute,
	Link,
	Outlet,
	useLocation,
} from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

import { Problem } from "@/components/basics";
import { Menu } from "@/components/menu";
import { SpeedBanner } from "@/components/speed";
import { Start } from "@/components/start";
import { useOverview } from "@/lib/overview";

export const Route = createRootRoute({
	component: Root,
	notFoundComponent: () => (
		<p>
			There is nothing here.{" "}
			<Link className="link" to="/">
				Go to the start
			</Link>
		</p>
	),
});

const PAGES = [
	["/", "Now"],
	["/events", "Events"],
	["/outages", "Outages"],
] as const;

/** Set apart, because here you change something. */
const TOOLS = [
	["/test", "Test bench", "pill-dark"],
	["/setup", "Setup", "pill-cream"],
] as const;

/** What the menu of a phone lists above the test bench. */
const MENU = [...PAGES, ["/setup", "Setup"]] as const;

function Root() {
	const { pathname } = useLocation();
	if (pathname === "/start") return <Outlet />;
	// A private link has to work without a sandbox.
	if (pathname !== "/open") return <Sandbox />;
	return (
		<Frame>
			<main>
				<Outlet />
			</main>
		</Frame>
	);
}

function Frame({ children }: { children: ReactNode }) {
	return (
		<div className="mx-auto max-w-5xl px-4 pt-2 pb-20 sm:px-6 sm:pt-4 sm:pb-24">
			{children}
		</div>
	);
}

function Sandbox() {
	const overview = useOverview();
	// No sandbox in this browser yet.
	if (overview.data === null) return <Start />;
	// The menu would only flash by for someone who gets the start page next.
	if (overview.isPending) {
		return (
			<Frame>
				<p className="py-4">Loading…</p>
			</Frame>
		);
	}
	return (
		<Frame>
			<header className="mb-8 flex items-center gap-x-8 sm:mb-12">
				<div>
					<Link
						to="/start"
						aria-label="Mint, back to the start page"
						className="heading hover:text-blue -ml-1.5 inline-flex min-h-11 items-center gap-0.5 text-xl font-bold"
					>
						<ChevronLeft
							aria-hidden="true"
							strokeWidth={2.5}
							className="text-soft size-5"
						/>
						Mint
					</Link>
				</div>
				<nav
					aria-label="Pages"
					className="flex flex-1 items-center justify-end sm:justify-between"
				>
					<div className="flex gap-x-7 max-sm:hidden">
						{PAGES.map(([to, name]) => (
							<Link
								key={to}
								to={to}
								preload="viewport"
								activeOptions={{ exact: to === "/", includeSearch: false }}
								activeProps={{ className: "text-ink font-bold" }}
								inactiveProps={{
									className: "text-soft hover:text-ink font-medium",
								}}
								// As wide as when it is bold, so the others never move.
								data-name={name}
								className="flex min-h-11 flex-col justify-center text-lg after:invisible after:h-0 after:overflow-hidden after:font-bold after:content-[attr(data-name)/'']"
							>
								{name}
							</Link>
						))}
					</div>
					<div className="flex gap-2 max-sm:hidden">
						{TOOLS.map(([to, name, look]) => (
							<Link
								key={to}
								to={to}
								preload="viewport"
								activeProps={{ className: "bg-blue text-white" }}
								inactiveProps={{ className: look }}
								className="pill"
							>
								{name}
							</Link>
						))}
					</div>
					<Menu pages={MENU} />
				</nav>
			</header>
			<main>
				<SpeedBanner />
				{overview.error && (
					<div className="mb-6">
						<Problem error={overview.error} />
						{overview.data && <p>What you see may be out of date.</p>}
					</div>
				)}
				{overview.data && <Outlet />}
			</main>
		</Frame>
	);
}
