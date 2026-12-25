import {
	createRootRoute,
	Link,
	Outlet,
	useLocation,
} from "@tanstack/react-router";

import { Problem } from "@/components/basics";
import { SpeedBanner } from "@/components/speed";
import { TryIt } from "@/components/try-it";
import { isSignedOut } from "@/lib/orpc";
import { useOverview } from "@/lib/overview";

export const Route = createRootRoute({
	component: Root,
	notFoundComponent: () => (
		<p>
			There is nothing here.{" "}
			<Link className="underline" to="/">
				Go to the start
			</Link>
		</p>
	),
});

const PAGES = [
	["/", "Now"],
	["/events", "Events"],
	["/outages", "Outages"],
	["/test", "Test bench"],
	["/setup", "Setup"],
] as const;

function Root() {
	// A private link has to work without a sandbox.
	const isLink = useLocation().pathname === "/open";
	return (
		<div className="mx-auto max-w-2xl px-4 py-6">
			{isLink ? (
				<main>
					<Outlet />
				</main>
			) : (
				<Sandbox />
			)}
		</div>
	);
}

function Sandbox() {
	const overview = useOverview();
	if (isSignedOut(overview.error)) {
		return (
			<main>
				<TryIt />
			</main>
		);
	}
	return (
		<>
			<header className="mb-8 flex flex-wrap items-center gap-x-5">
				<p className="font-semibold">Mint</p>
				<nav aria-label="Pages" className="flex flex-wrap gap-x-5">
					{PAGES.map(([to, name]) => (
						<Link
							key={to}
							to={to}
							activeOptions={{ exact: to === "/", includeSearch: false }}
							activeProps={{ className: "underline" }}
							className="flex min-h-11 items-center hover:underline"
						>
							{name}
						</Link>
					))}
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
				{overview.data ? <Outlet /> : !overview.error && <p>Loading…</p>}
			</main>
		</>
	);
}
