import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/app/lib/seo";

export const metadata: Metadata = { robots: PRIVATE_ROBOTS };
export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) { return children; }
