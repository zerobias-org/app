import { EmptyState } from "./EmptyState";
import { APP_NAME, APP_TITLE } from "@/lib/app";

/** The starting page once the starter pages are gone: what to do next, until the app has pages of its own. */
export function HomeEmpty() {
  return (
    <div className="page home">
      <EmptyState icon="rocket_launch" title="Nothing here yet" fill testId="home-empty">
        <div className="get-started">
          <p>{APP_TITLE} is running: signed in, in your org, with the ZeroBias frame around it. Here&apos;s how to make it yours.</p>
          <div className="block" data-testid="home-steps-page">
            <h2>Add your first page</h2>
            <p>From the repo root, <code>node scripts/add-page.mjs {APP_NAME} reports</code> does steps 1 to 3. By hand:</p>
            <ol>
              <li>Add <code>src/app/&lt;path&gt;/page.tsx</code>.</li>
              <li>Add its path to <code>ROUTES</code> in <code>src/lib/routes.ts</code>.</li>
              <li>Add a nav item in <code>src/lib/nav.ts</code>: <code>{`{ label: "Reports", path: "/reports", icon: "description" }`}</code>.</li>
              <li>Point <code>START</code> in <code>src/app/page.tsx</code> at it.</li>
            </ol>
          </div>
          <div className="block" data-testid="home-steps-publish">
            <h2>Before you publish</h2>
            <ol>
              <li>Run <code>npm run gen:nav</code> and commit <code>generated_nav/</code> (CI checks it).</li>
              <li>Replace the default icons in <code>public/images/nav/color/</code> and <code>white/</code> (keep the file names).</li>
              <li>Set <code>zerobias.nav</code> in <code>package.json</code>: name, description, tile order and an accent colour no other app uses.</li>
            </ol>
          </div>
        </div>
      </EmptyState>
    </div>
  );
}
