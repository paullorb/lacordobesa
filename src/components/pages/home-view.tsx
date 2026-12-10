import { cacheLife } from "next/cache";
import Link from "next/link";
import { Fragment } from "react";
import { ArrowIcon, PhoneIcon, PinIcon, WhatsAppIcon } from "@/components/icons";
import { ChapterNav } from "@/components/chapter-nav";
import { CheerCursor } from "@/components/cheer-cursor";
import { HeroCursor } from "@/components/hero-cursor";
import { HeroLight } from "@/components/hero-light";
import { HeroAtlas, HeroFondo } from "@/components/hero-atlas";
import { DEFAULT_HERO } from "@/lib/hero-options";
import { ReadingMotion } from "@/components/reading-motion";
import { OpeningHours, type HoursRow } from "@/components/opening-hours";
import { ContactAddress, ContactEmail, ContactPhone, ContactRow } from "@/components/contact-row";
import { SolBackdrop } from "@/components/sol-backdrop";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { JsonLd } from "@/components/json-ld";
import { PhotoStrip } from "@/components/photo-strip";
import { OpenStatus } from "@/components/open-status";
import { PhoneNote } from "@/components/phone-note";
import { ShareButton } from "@/components/share-button";
import { SiteHeader } from "@/components/site-header";
import { VenueMap } from "@/components/venue-map";
import { NeighbourhoodMap } from "@/components/neighbourhood-map";
import { ReservationForm } from "@/components/reservation-form";
import { CONTACT, whatsappHref } from "@/lib/contact";
import { addDays, todayISO } from "@/lib/dates";
import { getDictionary } from "@/lib/dictionaries";
import { localeHref, type Locale } from "@/lib/i18n";
import { faqEntries } from "@/lib/faq";
import { getPreorderSettings } from "@/lib/preorders";
import { faqJsonLd, restaurantJsonLd, websiteJsonLd } from "@/lib/structured-data";
import {
  fmtTime,
  getAnnouncement,
  getHomePhotos,
  getOpeningHours,
  getReservationSettings,
  getUpcomingClosures,
} from "@/lib/data";
import { getInstagramPosts } from "@/lib/instagram";

export const HOME_PATH = "/";

export async function HomeView({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).home;
  const href = (path: string) => localeHref(locale, path);
  const [announcement, hours, closures, reservation, photos, instagram, preorder] = await Promise.all([
    getAnnouncement(),
    getOpeningHours(),
    getUpcomingClosures(),
    getReservationSettings(),
    getHomePhotos(),
    getInstagramPosts(),
    getPreorderSettings(),
  ]);
  const faq = faqEntries(locale, { hours, reservationsEnabled: reservation.enabled, preordersEnabled: preorder.enabled });

  // The open-now status runs in the browser, so it gets just the fields it reads.
  const openingHours = hours.map(({ weekday, opens, closes, is_closed }) => ({ weekday, opens, closes, is_closed }));
  const hoursRows: HoursRow[] = [1, 2, 3, 4, 5, 6, 0].map((wd) => {
    const h = hours.find((x) => x.weekday === wd);
    const closed = !h || h.is_closed || !h.opens || !h.closes;
    return { weekday: wd, label: t.weekdays[wd], text: closed ? t.closedLabel : t.hoursRange(fmtTime(h.opens), fmtTime(h.closes)), closed };
  });
  const chapters = [
    { id: "geschichte", label: t.chapters.story, icon: "story" },
    ...(photos.featured.length || instagram.length ? [{ id: "fotos", label: t.chapters.photos, icon: "gallery" }] : []),
    { id: "reservieren", label: t.chapters.reserve, icon: "reserve" },
    { id: "besuch", label: t.chapters.visit, icon: "visit" },
  ];

  // The hero design (src/app/hero/) is on .site in the server HTML, so it is in the first paint.
  return (
    <div className="site" data-hero-host="" data-hero={DEFAULT_HERO}>
      <JsonLd data={restaurantJsonLd(hours, locale, reservation.enabled, closures)} />
      <JsonLd data={websiteJsonLd(locale)} />
      <JsonLd data={faqJsonLd(faq, locale)} />
      {announcement && <div className="announcement">{announcement}</div>}
      <SiteHeader whatsappHref={whatsappHref()} locale={locale} path={HOME_PATH} />
      {/* Wide screens only (see .chapter-nav): the page chapters, with the current one marked. */}
      <ChapterNav label={t.chaptersLabel} chapters={chapters} />
      <CheerCursor locale={locale} />
      <HeroFondo />
      <ReadingMotion />

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          {/* The province of Córdoba behind the headline. Decoration only (aria-hidden); the scrim in
              .hero::before keeps the copy readable on top of it. */}
          <div className="hero-map" aria-hidden="true" />
          <HeroLight />
          {/* The drawn layer of the hero designs; .hero-map and HeroLight are the classic hero. */}
          <HeroAtlas />
          <div className="hero-content">
            {/* One span, so the sentence is a single flex item that wraps like text. */}
            <p className="eyebrow">
              <span className="eyebrow-text">
                {t.heroEyebrow}
              </span>
            </p>
            {/* Each line is its own block and each word its own clipped box, so the headline rises
                word by word out of its own baseline. The spaces between the boxes are real text,
                so the heading still reads as two sentences. */}
            <h1 id="hero-title">
              <span className="hero-line">{words(t.heroTitleLine1, 0)}</span>
              <em className="hero-line">{words(t.heroTitleLine2, t.heroTitleLine1.split(" ").length)}</em>
            </h1>
            <p className="hero-text">{t.heroText}</p>
            <div className="hero-actions">
              <a className="button button-light" href="#reservieren">
                {t.heroReserve} <ArrowIcon direction="down" />
              </a>
              <Link className="text-link" href={href("/karte")}>
                {t.heroMenu}
              </Link>
            </div>
            <PhoneNote locale={locale} className="hero-phone" />
          </div>
          <div className="hero-note">
            <OpenStatus hours={openingHours} closures={closures} locale={locale} />
            <Logo />
          </div>
          {/* The page goes on below the fold: said by the pointer, not by a word in the corner. */}
          <HeroCursor />
        </section>

        <section className="section story-section" id="geschichte">
          {/* The Sol de Mayo behind the story, turning slowly with the scroll. The map of Córdoba
              is the hero's; this chapter gets the sun from the flag instead. */}
          <SolBackdrop />
          <div className="intro-grid">
            <div className="intro-copy">
              <p className="eyebrow">{t.storyEyebrow}</p>
              <h2>{t.storyTitle}</h2>
              {/* Lit word by word as they are read (see reading-motion.tsx); plain text in the HTML. */}
              <p data-read="words">{t.storyP1}</p>
              <p data-read="words">{t.storyP2}</p>
              <p className="signature">{t.storySignature}</p>
            </div>
          </div>
        </section>

        <PhotoStrip locale={locale} featured={photos.featured} posts={instagram} />

        <section className="reserve-section" id="reservieren">
          <div className="section reserve-grid">
            <div className="reserve-copy">
              <p className="eyebrow">{t.reserveEyebrow}</p>
              <h2>{t.reserveTitle}</h2>
              {/* The phone sits here rather than in the navbar: the moment somebody wants to call is
                  the moment they are halfway through picking a date and would rather just ask. */}
              <a className="reserve-call" href={`tel:${CONTACT.phoneE164}`}>
                <PhoneIcon size={16} />
                <span>
                  {t.reserveCallPrefix}
                  <strong>{CONTACT.phoneDisplay}</strong>
                </span>
              </a>
            </div>
            {reservation.enabled ? (
              <ReservationForm
                locale={locale}
                maxPartySize={reservation.max_party_size}
                {...(await dateBounds(reservation.max_days_ahead))}
                closedWeekdays={hours.filter((h) => h.is_closed || !h.opens || !h.closes).map((h) => h.weekday)}
                phoneHref={`tel:${CONTACT.phoneE164}`}
                phoneLabel={CONTACT.phoneDisplay}
              />
            ) : (
              <div className="form-success">
                <strong>{t.reserveClosedTitle}</strong>
                <p>
                  {t.reserveClosedText}
                  <a href={`tel:${CONTACT.phoneE164}`}>{CONTACT.phoneDisplay}</a>
                </p>
              </div>
            )}
          </div>
        </section>

        <section className="section" id="besuch">
          <div className="visit">
            <div className="visit-copy">
              <p className="eyebrow">{t.visitEyebrow}</p>
              <h2>{t.visitHeading}</h2>
              <div className="visit-card">
                <h3>{CONTACT.name}</h3>
                <ContactRow kind="address" label={t.visitAddressLabel}>
                  <ContactAddress />
                </ContactRow>
                <ContactRow kind="hours" label={t.visitHours}>
                  <OpenStatus hours={openingHours} closures={closures} locale={locale} className="open-status-inline" />
                  <OpeningHours rows={hoursRows} todayLabel={t.todayMark} variant="grid" />
                </ContactRow>
                <ContactRow kind="phone" label={t.callLabel}>
                  <ContactPhone />
                </ContactRow>
                <ContactRow kind="email" label={t.writeLabel}>
                  <ContactEmail />
                </ContactRow>
                <div className="visit-actions">
                  <a className="button" href={whatsappHref()} target="_blank" rel="noreferrer">
                    <WhatsAppIcon /> WhatsApp <ArrowIcon direction="up-right" />
                  </a>
                  <a className="button secondary" href={CONTACT.mapsUrl} target="_blank" rel="noreferrer">
                    <PinIcon /> {t.visitRoute} <ArrowIcon direction="up-right" />
                  </a>
                  <ShareButton
                    locale={locale}
                    title={t.shareTitle(CONTACT.name)}
                    text={t.shareText}
                  />
                </div>
              </div>
            </div>
            {/* The wrapper is the grid cell and stretches to the contact card beside it; the map
                inside is sticky, so it rides along as the card is read. */}
            <div className="visit-media">
              <NeighbourhoodMap locale={locale} />
            </div>
          </div>
          <VenueMap
            locale={locale}
            query={`${CONTACT.name}, ${CONTACT.street}, ${CONTACT.city}`}
            label={`${CONTACT.street}, ${CONTACT.city}`}
            openUrl={CONTACT.mapsUrl}
          />
        </section>

        {/* Plain questions with plain answers: what people ask a search engine or an assistant about
            the place, answered in the words the FAQPage graph above repeats. */}
        <section className="section faq-section" id="fragen" aria-labelledby="faq-title">
          <p className="eyebrow">{getDictionary(locale).faq.eyebrow}</p>
          <h2 id="faq-title">{getDictionary(locale).faq.title}</h2>
          <div className="faq-list" data-accordion>
            {faq.map((entry) => (
              <details key={entry.id} id={`frage-${entry.id}`}>
                <summary>
                  <h3>{entry.question}</h3>
                </summary>
                <div className="faq-answer">
                  <p>{entry.answer}</p>
                </div>
              </details>
            ))}
          </div>
          <p className="faq-links">
            <Link href={href("/karte")}>{t.heroMenu}</Link>
            <Link href={href("/vorbestellen")}>{getDictionary(locale).nav.preorder}</Link>
            <Link href={href("/catering")}>{getDictionary(locale).footer.celebrate}</Link>
          </p>
        </section>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}

/** One clipped box per word of the headline, numbered on through both lines so the stagger does
 *  not restart on the second. The box is what the word rises out of (see .hero-word). */
function words(line: string, offset: number) {
  return line.split(" ").map((word, i) => (
    <Fragment key={word + i}>
      {i > 0 && " "}
      <span className="hero-word" style={{ "--w": offset + i } as React.CSSProperties}>
        <span>{word}</span>
      </span>
    </Fragment>
  ));
}

/** Date-picker bounds. Baked into the static shell, so the clock is only read when the entry is
 *  refreshed, and the RPC re-validates the date anyway.
 *
 *  "minutes" rather than "hours": the "hours" profile keeps an entry usable for a *day*, so the
 *  first visitor after midnight was handed yesterday as the earliest bookable date. The calendar
 *  corrects that against the browser's own clock as well; this keeps the server's answer from
 *  being a day out in the first place. */
async function dateBounds(maxDaysAhead: number) {
  "use cache";
  cacheLife("minutes");
  const today = todayISO();
  return { minDate: today, maxDate: addDays(today, maxDaysAhead) };
}
