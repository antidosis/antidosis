import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to antidosis — the Central Coast exchange network. Post needs, message verified locals, and manage your exchanges.",
  alternates: { canonical: "https://antidosis.com/login" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: "https://antidosis.com/login",
    siteName: "antidosis",
    title: "Sign In — antidosis",
    description: "Sign in to the Central Coast exchange network.",
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
