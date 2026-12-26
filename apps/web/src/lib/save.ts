import {
	type QueryKey,
	useMutation,
	useMutationState,
} from "@tanstack/react-query";
import { useState } from "react";

import { queryClient, refusal } from "./orpc";

/**
 * For a choice that is saved as soon as it is made. `saving` has the choices
 * still on their way, oldest first: show the last one as if it was saved, and
 * never turn the control off meanwhile, that looks like a flash. When a choice
 * can't be saved it leaves `saving`, and `problem` says so.
 */
export function useSave<Choice>(options: {
	/** Choices with the same name are saved one after the other. */
	name: string;
	save: (choice: Choice) => Promise<unknown>;
	/** The answer that has the choice in it, and how to write it there. */
	queryKey: QueryKey;
	keep: (choice: Choice) => void;
	/** For the message, like "We couldn't change the speed". */
	couldNot: (choice: Choice) => string;
}) {
	const mutationKey = ["save", options.name];
	const [problem, setProblem] = useState<Error | null>(null);
	const { mutate } = useMutation({
		mutationKey,
		scope: { id: options.name },
		// Offline it fails right away, instead of looking saved until later.
		networkMode: "always",
		mutationFn: options.save,
		onMutate: () => setProblem(null),
		onSuccess: async (_, choice) => {
			// A look that began before the choice was saved would undo it.
			await queryClient.cancelQueries({ queryKey: options.queryKey });
			options.keep(choice);
		},
		onError: (error, choice) => {
			const why = refusal(error) ?? "Try again.";
			setProblem(
				new Error(`${options.couldNot(choice)}, so we put it back. ${why}`),
			);
		},
		onSettled: () => {
			queryClient.invalidateQueries();
		},
	});
	const saving = useMutationState({
		filters: { mutationKey, exact: true, status: "pending" },
		select: (mutation) => mutation.state.variables as Choice,
	});
	return { save: mutate, saving, problem };
}
