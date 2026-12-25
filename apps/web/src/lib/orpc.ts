import type { AppRouterClient } from "@mint/api/routers/index";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient } from "@tanstack/react-query";

/** No sandbox in this browser yet. */
export const isSignedOut = (error: unknown) =>
	error instanceof ORPCError && error.status === 401;

/** The server said no, and trying again doesn't change that. */
const isRefused = (error: unknown) =>
	error instanceof ORPCError && error.status < 500;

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
