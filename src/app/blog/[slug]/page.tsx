import Link from "next/link";
import { notFound } from "next/navigation";

import { ArrowLeft, Clock, Calendar, Tag } from "lucide-react";
import type { Metadata } from "next";

import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { blogPosts, getPostBySlug } from "@/lib/blog";

const siteUrl = "https://antidosis.com";

// /scenario is a prebuilt static app served outside the Next router, so it
// must be a plain anchor (see AGENTS.md) — flagged via `external`.
const EXPLORE_LINKS = [
  {
    href: "/exchange",
    label: "Browse the exchange",
    description: "Live needs from verified locals on the Central Coast.",
    external: false,
  },
  {
    href: "/how-it-works",
    label: "How it works",
    description: "Posting, matching, contracts and reputation, explained.",
    external: false,
  },
  {
    href: "/store",
    label: "Mesh store",
    description: "Off-grid radio nodes built by verified local makers.",
    external: false,
  },
  {
    href: "/scenario",
    label: "When the coast goes quiet",
    description: "An illustrative scenario of the mesh network in action.",
    external: true,
  },
];

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return blogPosts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    return {
      title: "Article Not Found",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      type: "article",
      locale: "en_AU",
      url: `${siteUrl}/blog/${post.slug}`,
      siteName: "antidosis",
      title: `${post.title} — antidosis`,
      description: post.excerpt,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt ?? post.publishedAt,
      authors: [post.author],
      tags: post.tags,
      images: [
        {
          url: "/images/social-card.png",
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${post.title} — antidosis`,
      description: post.excerpt,
      images: ["/images/social-card.png"],
    },
    alternates: {
      canonical: `${siteUrl}/blog/${post.slug}`,
    },
  };
}

function parseInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let key = 0;

  // Combined regex for **bold** and *italic*
  const regex = /(\*\*(.+?)\*\*)|(\*(.+?)\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<span key={key++}>{text.slice(lastIndex, match.index)}</span>);
    }
    if (match[2] !== undefined) {
      // Bold
      parts.push(
        <strong key={key++} className="text-gold font-medium">
          {match[2]}
        </strong>
      );
    } else if (match[4] !== undefined) {
      // Italic
      parts.push(
        <em key={key++} className="text-parchment italic">
          {match[4]}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(<span key={key++}>{text.slice(lastIndex)}</span>);
  }

  return parts.length > 0 ? parts : [<span key={key++}>{text}</span>];
}

function isTableRow(line: string): boolean {
  return line.trim().startsWith("|") && line.trim().endsWith("|");
}

function isTableSeparator(line: string): boolean {
  return /^\|[\s|:\-]+\|$/.test(line.trim());
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

function renderTable(rows: string[], startKey: number): [React.ReactNode, number] {
  let key = startKey;
  const headerCells = parseTableRow(rows[0]);
  const dataRows = rows.slice(1).filter((r) => !isTableSeparator(r));

  return [
    <div key={key++} className="overflow-x-auto mb-6">
      <table className="w-full text-left border border-line">
        <thead>
          <tr className="bg-raise">
            {headerCells.map((cell, ci) => (
              <th
                key={ci}
                className="px-4 py-3 text-xs font-mono uppercase tracking-wider text-gold border-b border-line"
              >
                {parseInlineMarkdown(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dataRows.map((row, ri) => {
            const cells = parseTableRow(row);
            return (
              <tr key={ri} className="border-b border-line last:border-0">
                {cells.map((cell, ci) => (
                  <td key={ci} className="px-4 py-3 text-sm text-parchment leading-relaxed">
                    {parseInlineMarkdown(cell)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>,
    key,
  ];
}

function renderMarkdownContent(content: string) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let key = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Collect consecutive table rows
    if (isTableRow(line)) {
      const tableRows: string[] = [line];
      let j = i + 1;
      while (j < lines.length && isTableRow(lines[j])) {
        tableRows.push(lines[j]);
        j++;
      }
      const [tableEl, nextKey] = renderTable(tableRows, key);
      elements.push(tableEl);
      key = nextKey;
      i = j - 1;
      continue;
    }

    // Collect consecutive blockquote lines
    if (line.startsWith("> ")) {
      const quoteLines: string[] = [line.slice(2)];
      let j = i + 1;
      while (j < lines.length && lines[j].startsWith("> ")) {
        quoteLines.push(lines[j].slice(2));
        j++;
      }
      elements.push(
        <blockquote
          key={key++}
          className="border-l-2 border-sun pl-4 py-2 my-4 bg-raise/50 rounded-r"
        >
          <p className="text-sm text-parchment italic leading-relaxed">
            {parseInlineMarkdown(quoteLines.join(" "))}
          </p>
        </blockquote>
      );
      i = j - 1;
      continue;
    }

    // Collect consecutive ordered list items
    const orderedMatch = line.match(/^(\d+)\.\s/);
    if (orderedMatch) {
      const listItems: string[] = [line.slice(orderedMatch[0].length)];
      let j = i + 1;
      while (j < lines.length) {
        const nextMatch = lines[j].match(/^(\d+)\.\s/);
        if (nextMatch) {
          listItems.push(lines[j].slice(nextMatch[0].length));
          j++;
        } else {
          break;
        }
      }
      elements.push(
        <ol key={key++} className="list-decimal ml-6 mb-4 space-y-2">
          {listItems.map((item, idx) => (
            <li key={idx} className="text-sm text-parchment pl-2">
              {parseInlineMarkdown(item)}
            </li>
          ))}
        </ol>
      );
      i = j - 1;
      continue;
    }

    if (line.startsWith("# ")) {
      elements.push(
        <h1 key={key++} className="heading-display text-3xl md:text-4xl text-gold mt-12 mb-6">
          {parseInlineMarkdown(line.slice(2))}
        </h1>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2 key={key++} className="heading-display text-xl md:text-2xl text-gold mt-10 mb-4">
          {parseInlineMarkdown(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <h3 key={key++} className="heading-display text-lg text-gold mt-8 mb-3">
          {parseInlineMarkdown(line.slice(4))}
        </h3>
      );
    } else if (line.startsWith("- ")) {
      elements.push(
        <li key={key++} className="text-sm text-parchment ml-4 mb-2 list-disc">
          {parseInlineMarkdown(line.slice(2))}
        </li>
      );
    } else if (line.startsWith("---")) {
      elements.push(<hr key={key++} className="border-line my-8" />);
    } else if (line.trim() === "") {
      elements.push(<div key={key++} className="h-4" />);
    } else if (line.startsWith("**") && line.endsWith("**")) {
      elements.push(
        <p key={key++} className="text-sm text-gold font-medium mb-4">
          {parseInlineMarkdown(line.slice(2, -2))}
        </p>
      );
    } else {
      elements.push(
        <p key={key++} className="text-sm text-parchment leading-relaxed mb-4">
          {parseInlineMarkdown(line)}
        </p>
      );
    }
  }

  return elements;
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const postUrl = `${siteUrl}/blog/${post.slug}`;
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt ?? post.publishedAt,
    inLanguage: "en-AU",
    author: {
      "@type": "Organization",
      name: post.author,
      url: siteUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "antidosis",
      url: siteUrl,
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/android-chrome-512x512.png`,
        width: 512,
        height: 512,
      },
    },
    image: `${siteUrl}/images/social-card.png`,
    mainEntityOfPage: { "@type": "WebPage", "@id": postUrl },
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${siteUrl}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: postUrl },
    ],
  };

  return (
    <>
      <Navbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <main className="min-h-screen pt-20">
        <article className="max-w-3xl mx-auto px-4 md:px-8 py-12 md:py-20">
          {/* Back link */}
          <Link
            href="/blog"
            className="inline-flex items-center text-[13px] text-ash hover:text-gold transition-colors mb-8"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to the transmission log
          </Link>

          {/* Meta */}
          <div className="flex flex-wrap gap-2 mb-6">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 bg-mercury/5 border border-mercury/10 text-mercury"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Title */}
          <h1 className="heading-display text-3xl md:text-5xl text-gold mb-6">{post.title}</h1>

          {/* Author / date */}
          <div className="flex items-center gap-4 text-xs text-ash mb-12 pb-8 border-b border-line">
            <span className="flex items-center gap-1.5">
              <Calendar className="h-3 w-3" />
              {new Date(post.publishedAt).toLocaleDateString("en-AU", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            {post.updatedAt && (
              <span>
                Updated{" "}
                {new Date(post.updatedAt).toLocaleDateString("en-AU", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Clock className="h-3 w-3" />
              {post.readingTime}
            </span>
            <span className="flex items-center gap-1.5">
              <Tag className="h-3 w-3" />
              {post.author}
            </span>
          </div>

          {/* Content */}
          <div>{renderMarkdownContent(post.content)}</div>

          {/* Share / CTA */}
          <div className="mt-16 pt-8 border-t border-line">
            <p className="text-sm text-parchment mb-4">
              Found this helpful? Post a need and put it into practice.
            </p>
            <Link
              href="/needs/new"
              className="inline-flex items-center gap-2 px-4 py-2 bg-mercury/10 border border-mercury/20 text-sm text-mercury hover:bg-mercury/20 transition-colors"
            >
              Post a Need
              <ArrowLeft className="h-4 w-4 rotate-180" />
            </Link>
          </div>

          {/* Keep exploring */}
          <nav aria-label="Keep exploring" className="mt-12 pt-8 border-t border-line">
            <p className="text-[11px] font-mono uppercase tracking-wider text-ash mb-4">
              Keep exploring
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {EXPLORE_LINKS.map((link) =>
                link.external ? (
                  <a
                    key={link.href}
                    href={link.href}
                    className="block px-4 py-3 bg-raise/50 border border-line hover:border-mercury/30 transition-colors"
                  >
                    <span className="block text-sm text-gold">{link.label}</span>
                    <span className="block text-xs text-ash mt-1">{link.description}</span>
                  </a>
                ) : (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="block px-4 py-3 bg-raise/50 border border-line hover:border-mercury/30 transition-colors"
                  >
                    <span className="block text-sm text-gold">{link.label}</span>
                    <span className="block text-xs text-ash mt-1">{link.description}</span>
                  </Link>
                )
              )}
            </div>
          </nav>
        </article>
      </main>
      <Footer />
    </>
  );
}
