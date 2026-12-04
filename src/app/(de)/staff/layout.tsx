import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RegisterServiceWorker } from "@/components/staff/register-sw";
import { staffDisplayName } from "@/lib/staff";
import { staffSession } from "@/lib/auth";
import { APPS, ICONS } from "@/lib/brand";
import { StaffNav } from "@/app/staff/nav";
import { Logo } from "@/components/logo";
import { SignOutButton } from "@/components/staff/sign-out-button";

export const metadata: Metadata = {
  // Its own manifest, name and home-screen tile, so it installs beside the public site, not over it.
  manifest: APPS.staff.path,
  icons: { icon: [...ICONS.favicon], apple: APPS.staff.appleIcon },
  title: { default: "Equipo", template: "%s · La Cordobesa Equipo" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: "default", title: APPS.staff.shortName },
};

export const viewport: Viewport = { themeColor: APPS.staff.themeColor };

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <div className="staff" lang="es-AR">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          {/* Signed out, /staff only bounces back to the login page, so the logo leads home instead:
              in the iPhone app there is no address bar, and this is the only way back to the site. */}
          <Suspense fallback={<BrandLink href="/staff" />}>
            <BrandLinkForSession />
          </Suspense>
          {/* Reads the session, so it streams in; the rest of the chrome stays static. */}
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <NavIfSignedIn />
        </Suspense>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <RegisterServiceWorker />
    </div>
  );
}

function BrandLink({ href }: { href: "/" | "/staff" }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-serif text-lg">
      <Logo className="h-8 w-8" />
      La Cordobesa <span className="text-xs font-sans font-bold uppercase tracking-wider text-muted">Equipo</span>
    </Link>
  );
}

async function BrandLinkForSession() {
  const { user, isStaff } = await staffSession();
  return <BrandLink href={user && isStaff ? "/staff" : "/"} />;
}

async function UserMenu() {
  const { user, isStaff } = await staffSession();
  if (!user || !isStaff) return null;
  return <SignOutButton name={staffDisplayName(user.email)} />;
}

async function NavIfSignedIn() {
  const { user, isStaff, isAdmin } = await staffSession();
  if (!user || !isStaff) return null;
  return <StaffNav isAdmin={isAdmin} />;
}
