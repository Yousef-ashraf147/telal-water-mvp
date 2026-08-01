import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/app/lib/seo";

export const metadata: Metadata = { robots: PRIVATE_ROBOTS };
export default function OrderLayout({ children }: { children: React.ReactNode }) { return children; }
