import type { Metadata } from "next";
import { Roboto, Mitr } from "next/font/google";
import "material-symbols/outlined.css";
import "@/styles/main.scss";
import { SessionProvider } from "@/context/session-context";
import { AuthGate } from "@/components/AuthGate";
import { AppShell } from "@/components/AppShell";
import { APP_TITLE } from "@/lib/app";

const roboto = Roboto({ subsets: ["latin"], weight: ["300", "400", "500", "700"], variable: "--font-roboto" });
// The portal's brand font, for the "0" page loader only.
const mitr = Mitr({ subsets: ["latin"], weight: ["400"], variable: "--font-mitr" });

export const metadata: Metadata = {
  title: `${APP_TITLE} · ZeroBias`,
  icons: { icon: [{ url: "https://cdn.zerobias.com/static/images/zerobias/favicon.png", type: "image/png" }] },
};

// Sets the saved (or the OS) light/dark theme before first paint, so there's no flash of the wrong theme. The runtime
// side is src/lib/theme.ts.
const THEME_SCRIPT = `(function(){
  var STORAGE_KEY='zb-theme-preference',DARK_CLASS='dark-theme';
  try{
    var pref=localStorage.getItem(STORAGE_KEY);
    var isDark=pref==='dark'?true:pref==='light'?false:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);
    if(isDark){
      document.documentElement.classList.add(DARK_CLASS);
      document.addEventListener('DOMContentLoaded',function(){document.body.classList.add(DARK_CLASS);});
    }
    document.documentElement.style.colorScheme=isDark?'dark':'light';
  }catch(e){}
})();`;

/**
 * The app's composition root:
 *   SessionProvider  boots the ZeroBias client once; every page below can `useSession()`
 *   AuthGate         nothing renders until the user is signed in (the client redirects to the platform login otherwise)
 *   AppShell         the frame: header + left rail on its own; just the pages, in step with the portal, in its iframe
 *
 * A Server Component, so `metadata` is emitted at build time; the client side starts inside SessionProvider.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${roboto.variable} ${mitr.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <SessionProvider>
          <AuthGate>
            <AppShell>{children}</AppShell>
          </AuthGate>
        </SessionProvider>
      </body>
    </html>
  );
}
