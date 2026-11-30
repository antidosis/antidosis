import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contract Flow Demo",
  description:
    "Interactive walkthrough of the antidosis contract flow: negotiate terms, sign a written agreement, and complete an exchange with a verified local.",
  alternates: { canonical: "https://antidosis.com/demo/contract-flow" },
};

export default function ContractFlowDemoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
