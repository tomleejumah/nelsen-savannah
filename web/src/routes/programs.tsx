import { createFileRoute, Outlet, useChildMatches } from "@tanstack/react-router";

import {
  AI_FOCUS_AREAS,
  CAMPUS_PHASES,
  LEARNING_FORMAT,
  PARTNER_ECOSYSTEM,
} from "@/data/site";
import { MINI_APPS } from "@/data/mini-apps";

export const Route = createFileRoute("/programs")({
  head: () => ({
    meta: [
      { title: "Other Programmes | Nelsen Savannah" },
      {
        name: "description",
        content:
          "Explore other programmes across the Nelsen Savannah ecosystem.",
      },
      { property: "og:title", content: "Other Programmes | Nelsen Savannah" },
      {
        property: "og:description",
        content: "Discover other programmes in the Nelsen Savannah ecosystem.",
      },
    ],
  }),
  component: ProgramsLayout,
});

/** Parent of /programs/$slug — render child detail or the other programmes catalogue. */
function ProgramsLayout() {
  const childMatches = useChildMatches();
  if (childMatches.length > 0) return <Outlet />;
  return <ProgramsIndexPage />;
}

function ProgramsIndexPage() {
  return (
    <div className="pb-24">
      <section className="relative overflow-hidden bg-background px-5 pb-16 pt-36 sm:px-8 sm:pt-44">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,oklch(0.52_0.21_25_/_0.08),transparent_55%)]"
        />
        <div className="relative mx-auto max-w-4xl text-center">
          <p className="eyebrow text-ember">Nelsen Savannah ecosystem</p>
          <h1 className="mt-4 text-4xl font-bold text-foreground sm:text-6xl">
            Other programmes
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Discover the programmes connected to Nelsen Savannah. Each has its own identity and a
            place in our wider ecosystem.
          </p>
        </div>
      </section>

      <section
        aria-label="Other Nelsen Savannah programmes"
        className="mx-auto grid max-w-7xl gap-5 px-5 pb-8 pt-4 sm:px-8 sm:grid-cols-2 lg:grid-cols-3"
      >
        {MINI_APPS.map((app, i) => (
          <article
            key={app.id}
            className="group overflow-hidden rounded-3xl border border-border/70 bg-card transition duration-300 hover:-translate-y-1 hover:shadow-elevated"
          >
            <div className="flex min-h-56 items-center justify-center bg-muted/40 p-8">
              <img
                src={app.image}
                alt={`${app.name} programme logo`}
                width={176}
                height={176}
                loading="lazy"
                className="h-36 w-36 rounded-[2rem] object-contain transition-transform duration-500 group-hover:scale-105 sm:h-40 sm:w-40"
              />
            </div>
            <div className="flex items-center justify-between gap-4 p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ember">
                  Other programme · 0{i + 1}
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold">{app.name}</h2>
              </div>
              {app.url ? (
                <a
                  href={app.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${app.name}`}
                  className="shrink-0 rounded-full bg-brick px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
                >
                  Open
                </a>
              ) : (
                <span className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  Coming soon
                </span>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <p className="eyebrow text-ember">Learning format</p>
        <h2 className="mt-4 text-3xl font-bold">Blended, applied, and inclusive</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {LEARNING_FORMAT.map((item) => (
            <article
              key={item.title}
              className="rounded-3xl border border-border/70 bg-card p-7"
            >
              <h3 className="text-lg font-bold">{item.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-border/60 bg-background py-20 dark:bg-hero-gradient">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="eyebrow text-ember">2030 focus</p>
          <h2 className="mt-4 text-3xl font-bold text-foreground dark:text-on-dark">
            Campuses, AI solutions, and partners
          </h2>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {CAMPUS_PHASES.map((phase) => (
              <article
                key={phase.phase}
                className="rounded-3xl border border-border/70 bg-card p-7 dark:border-transparent dark:glass-dark"
              >
                <h3 className="font-display text-sm font-semibold text-ember">{phase.phase}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground dark:text-on-dark/70">
                  {phase.markets}
                </p>
              </article>
            ))}
          </div>
          <p className="mt-10 text-sm text-muted-foreground dark:text-on-dark/70">
            AI solution focus areas: {AI_FOCUS_AREAS.join(" • ")}.
          </p>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PARTNER_ECOSYSTEM.map((partner) => (
              <article
                key={partner.title}
                className="rounded-3xl border border-border/70 bg-card p-6 dark:border-transparent dark:glass-dark"
              >
                <h3 className="text-base font-bold">{partner.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground dark:text-on-dark/70">
                  {partner.detail}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
