import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import ReactDOM from "react-dom/client";

import "./index.css";
import dmSans from "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url";
import { preload } from "react-dom";
import { orpc, queryClient } from "./lib/orpc";
import { routeTree } from "./routeTree.gen";

// All at the same time, instead of one after the other.
preload(dmSans, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
// Opening a private link is what makes the sandbox there.
if (location.pathname !== "/open") {
	queryClient.prefetchQuery(orpc.overview.queryOptions());
}

// A page's code is there before the click.
const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

const rootElement = document.getElementById("app");
if (!rootElement) throw new Error("Root element not found");

ReactDOM.createRoot(rootElement).render(
	<QueryClientProvider client={queryClient}>
		<RouterProvider router={router} />
	</QueryClientProvider>,
);
