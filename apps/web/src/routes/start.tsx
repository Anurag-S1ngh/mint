import { createFileRoute } from "@tanstack/react-router";

import { Start } from "@/components/start";

/** The start page has its own address, for those who already have a sandbox. */
export const Route = createFileRoute("/start")({ component: Start });
