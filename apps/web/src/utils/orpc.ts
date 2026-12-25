import type { AppRouterClient } from "@mint/api/routers/index";
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient } from "@tanstack/react-query";

/** No sandbox in this browser yet. Trying again doesn't change that. */
export const isSignedOut = (error: unknown) =>
	error instanceof ORPCError && error.status === 401;

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: { retry: (count, error) => !isSignedOut(error) && count < 3 },
	},
});

export const client: AppRouterClient = createORPCClient(
	new RPCLink({ url: `${window.location.origin}/rpc` }),
);

export const orpc = createTanstackQueryUtils(client);
