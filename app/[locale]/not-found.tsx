import { NotFoundBody } from "@/app/components/not-found-body";

/** Locale-aware 404. The language is resolved client-side from the URL — see NotFoundBody. */
export default function LocaleNotFound() {
  return <NotFoundBody />;
}
