import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HeroPreviewRedirect } from "@/components/hero-preview-redirect";
import { HERO_OPTIONS } from "@/lib/hero-options";
import { SITE_NAME } from "@/lib/site";

/**
 * Share links for the hero options: /vorschau/mapa, /vorschau/noche, /vorschau/postal.
 *
 * A chat app builds its link preview from the HTML of the URL it was given and does not run
 * scripts, so this page carries the option's own card (og:image) and only then sends a browser on
 * to /?hero=<id>. A server redirect would hand the crawler the home page's card instead. Never
 * indexed: these are for the owners, not for search.
 */
export function generateStaticParams() {
  return HERO_OPTIONS.map((o) => ({ option: o.id }));
}

function find(option: string) {
  return HERO_OPTIONS.find((o) => o.id === option);
}

export async function generateMetadata({ params }: PageProps<"/vorschau/[option]">): Promise<Metadata> {
  const o = find((await params).option);
  if (!o) return {};
  const title = `Opción ${o.n}: ${o.title} · ${SITE_NAME}`;
  const image = { url: `/assets/og/hero-${o.id}.jpg`, width: 1200, height: 630, alt: title };
  return {
    title: { absolute: title },
    description: o.line,
    robots: { index: false, follow: false },
    openGraph: { title, description: o.line, siteName: SITE_NAME, images: [image], type: "website" },
    twitter: { card: "summary_large_image", title, description: o.line, images: [image.url] },
  };
}

export default async function Page({ params }: PageProps<"/vorschau/[option]">) {
  const o = find((await params).option);
  if (!o) notFound();
  const href = `/?hero=${o.id}`;
  return (
    <main className="section" style={{ textAlign: "center" }}>
      <HeroPreviewRedirect href={href} />
      <p className="eyebrow" style={{ justifyContent: "center" }}>Opción {o.n}</p>
      <h1 style={{ fontFamily: "var(--serif)", fontSize: "3rem" }}>{o.title}</h1>
      <p>{o.line}</p>
      <p>
        <a className="button" href={href}>Ver la página</a>
      </p>
    </main>
  );
}
