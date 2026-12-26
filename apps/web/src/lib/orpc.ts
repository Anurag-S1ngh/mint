import type { AppRouterClient } from "@mint/api/routers/index";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient } from "@tanstack/react-query";

/** The server said no, and trying again doesn't change that. */
const isRefused = (error: unknown): error is ORPCError<string, unknown> =>
	error instanceof ORPCError && error.status < 500;

/** The reason in the server's own words, if it gave one that helps. */
export const refusal = (error: unknown) =>
	isRefused(error) && error.code !== "NOT_FOUND" ? error.message : undefined;

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			retry: (count, error) => !isRefused(error) && count < 3,
			// Several parts of a page use the same answer, so they share it.
			staleTime: 2000,
		},
	},
});

export const client: AppRouterClient = createORPCClient(
	new RPCLink({ url: `${window.location.origin}/rpc` }),
);

export const orpc = createTanstackQueryUtils(client);
