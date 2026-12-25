import { createRootRoute, Outlet } from "@tanstack/react-router";

export const Route = createRootRoute({
	component: () => (
		<main className="mx-auto max-w-2xl space-y-8 px-4 py-8">
			<h1 className="text-xl font-semibold">Mint</h1>
			<Outlet />
		</main>
	),
	notFoundComponent: () => (
		<p>
			There is nothing here.{" "}
			<a className="underline" href="/">
				Go to the start
			</a>
		</p>
	),
});
