import { NotFoundBody } from "@/app/components/not-found-body";

/**
 * Root 404. Also serves unmatched paths *under* a locale (e.g. /en/nope), because Next only
 * uses [locale]/not-found.tsx when notFound() is called inside a route that actually matched.
 * NotFoundBody resolves the language from the URL.
 */
export default function RootNotFound() {
  return <NotFoundBody />;
}
