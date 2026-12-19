import { createFileRoute, redirect } from "@tanstack/react-router";

// Old address, kept so existing links and search results reach the corrected page.
export const Route = createFileRoute("/team/kennedy-mutua")({
  beforeLoad: () => {
    throw redirect({ to: "/team/kennedy-mutuku", statusCode: 301 });
  },
});
