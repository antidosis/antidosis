import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Join antidosis — the Central Coast exchange network. Create a free account to post needs, offer skills, and connect with verified locals.",
  alternates: { canonical: "https://antidosis.com/register" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: "https://antidosis.com/register",
    siteName: "antidosis",
    title: "Create Account — antidosis",
    description: "Join the Central Coast exchange network — free, verified, local.",
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
