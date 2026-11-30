import type { Metadata } from "next";

const siteUrl = "https://antidosis.com";

export const metadata: Metadata = {
  title: "Exchange Examples",
  description:
    "Real-world examples of exchanges on antidosis: skills, goods, services and favours traded between verified locals on the Central Coast, NSW.",
  alternates: { canonical: `${siteUrl}/examples` },
  openGraph: {
    type: "website",
    locale: "en_AU",
    url: `${siteUrl}/examples`,
    siteName: "antidosis",
    title: "Exchange Examples — antidosis",
    description:
      "Skills, goods, services and favours traded between verified locals on the Central Coast.",
    images: [
      {
        url: "/images/social-card.png",
        width: 1200,
        height: 630,
        alt: "Exchange examples on antidosis — Central Coast, NSW",
      },
    ],
  },
};

export default function ExamplesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
