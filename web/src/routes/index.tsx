import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  Code2,
  Compass,
  GraduationCap,
  Laptop,
  Lightbulb,
  MapPin,
  Palette,
  Share2,
  Wrench,
} from "lucide-react";

import heroImg from "@/assets/gallery-learners.jpg";
import {
  APPROACH,
  FACILITATORS,
  GOALS_2030,
  ORG,
  PROGRAMS,
  WHO_SHOULD_JOIN,
} from "@/data/site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nelsen Savannah — Practical digital skills for Africa's next builders" },
      {
        name: "description",
        content:
          "Robotics, data, software, design, and audio — practical digital skills at the Nelsen Savannah Innovation Hub in Nairobi.",
      },
      { property: "og:title", content: "Nelsen Savannah" },
      {
        property: "og:description",
        content:
          "Practical digital skills for Africa's next builders. Seven pathways at the Nairobi hub.",
      },
    ],
  }),
  component: Index,
});

const FEATURED_PROGRAMS = [
  {
    slug: "savannah-robotics-automation-lab",
    title: "Robotics & IoT",
    description: "Design and build intelligent systems for real-world challenges.",
    icon: Bot,
    tone: "brick",
    number: "01",
  },
  {
    slug: "savannah-data-ai-academy",
    title: "Data & AI",
    description: "Turn data into insight with modern tools and responsible AI.",
    icon: Lightbulb,
    tone: "ochre",
    number: "02",
  },
  {
    slug: "savannah-software-engineering-lab",
    title: "Software & Design",
    description: "Create useful digital products, from first idea to deployment.",
    icon: Code2,
    tone: "navy",
    number: "03",
  },
] as const;

const PATHWAYS = [
  { value: "7", label: "programme pathways", icon: GraduationCap },
  { value: "Nairobi", label: "innovation hub", icon: MapPin },
  { value: String(FACILITATORS.length), label: "lead facilitators", icon: Share2 },
  { value: "Project-based", label: "practical learning", icon: Laptop },
] as const;

function Index() {
  return (
    <div className="overflow-hidden bg-cream text-ink">
      {/* Hero */}
      <section className="relative isolate border-b border-hairline">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(ellipse_at_50%_0%,color-mix(in_oklch,var(--ochre)_18%,transparent),transparent_68%)]"
        />
        <div className="mx-auto max-w-7xl px-5 pb-14 pt-32 sm:px-8 sm:pb-20 sm:pt-40">
          <div className="mx-auto max-w-4xl text-center">
            <p className="eyebrow inline-flex items-center gap-3 text-brick">
              <span className="h-px w-8 bg-brick/50" />
              Nairobi, Kenya · Education & innovation hub
              <span className="h-px w-8 bg-brick/50" />
            </p>
            <h1 className="mx-auto mt-6 max-w-[17ch] font-display text-[2.8rem] font-semibold leading-[0.98] tracking-[-0.045em] text-ink sm:text-5xl md:text-6xl lg:text-[4.6rem]">
              Practical digital skills for Africa&apos;s next builders.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Explore robotics, data, software, design and audio through hands-on learning and
              real-world projects.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/programs"
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-ember-gradient px-6 py-3 text-sm font-semibold text-maroon-foreground shadow-ember-glow transition duration-300 hover:-translate-y-0.5 hover:opacity-95"
              >
                Explore programmes
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-brick/50 px-6 py-3 text-sm font-semibold text-brick transition-colors hover:bg-brick hover:text-white"
              >
                Talk to us
              </Link>
            </div>
          </div>

          <div className="mx-auto mt-12 grid max-w-6xl grid-cols-1 gap-3 sm:mt-16 sm:grid-cols-[1fr_0.34fr] lg:grid-cols-[1fr_0.42fr_0.82fr] lg:gap-0 lg:items-stretch lg:[--s:4rem] lg:[--g:0.75rem]">
            <figure className="group relative min-h-[18rem] overflow-hidden rounded-2xl border border-hairline bg-cream-deep sm:min-h-[22rem] lg:rounded-none lg:[clip-path:polygon(0_0,100%_0,calc(100%_-_var(--s))_100%,0_100%)]">
              <img
                src={heroImg}
                alt="Learners collaborating on a practical project at the Nelsen Savannah hub"
                width={1024}
                height={877}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.025]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" />
              <figcaption className="absolute bottom-4 left-4 text-sm font-medium text-white">
                Learn together. Build something real.
              </figcaption>
            </figure>
            <div className="relative z-10 flex min-h-48 flex-col items-center justify-center rounded-2xl border border-ochre bg-ochre px-5 py-8 text-center text-ink sm:min-h-0 lg:-mx-[calc(var(--s)_-_var(--g))] lg:rounded-none lg:border-0 lg:px-7 lg:[clip-path:polygon(var(--s)_0,100%_0,calc(100%_-_var(--s))_100%,0_100%)]">
              <Lightbulb className="h-10 w-10" strokeWidth={1.5} />
              <p className="mt-5 font-display text-2xl font-semibold leading-tight sm:text-3xl">
                Learn by building
              </p>
              <span className="mt-4 h-1 w-12 rounded-full bg-brick" />
            </div>
            <div className="relative flex min-h-48 flex-col justify-between overflow-hidden rounded-2xl border border-hairline bg-ink-deep p-6 text-on-ink-deep sm:min-h-0 lg:rounded-none lg:pl-20 lg:[clip-path:polygon(var(--s)_0,100%_0,100%_100%,0_100%)]">
              <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full border border-white/10" />
              <div className="absolute -right-3 -top-3 h-32 w-32 rounded-full border border-white/10" />
              <Wrench className="relative h-8 w-8 text-ochre" strokeWidth={1.5} />
              <div className="relative">
                <p className="font-display text-2xl leading-tight sm:text-3xl">
                  From curiosity to capability.
                </p>
                <p className="mt-3 max-w-xs text-sm leading-6 text-on-ink-deep/70">
                  Guided practice, thoughtful mentorship and projects you can show.
                </p>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-12 max-w-6xl">
            <div className="flex items-center gap-4 text-center">
              <span className="h-px flex-1 bg-hairline" />
              <h2 className="font-display text-lg font-semibold sm:text-xl">
                A practical path from curiosity to capability
              </h2>
              <span className="h-px flex-1 bg-hairline" />
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-y-6 sm:grid-cols-4 sm:gap-0">
              {PATHWAYS.map((item, index) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={`flex items-center justify-center gap-3 px-3 sm:px-5 ${index > 0 ? "sm:border-l sm:border-hairline" : ""}`}
                  >
                    <Icon className="h-7 w-7 shrink-0 text-brick" strokeWidth={1.7} />
                    <div>
                      <dt className="font-display text-lg font-semibold leading-tight text-ink sm:text-xl">
                        {item.value}
                      </dt>
                      <dd className="mt-0.5 text-xs leading-5 text-muted-foreground sm:text-sm">
                        {item.label}
                      </dd>
                    </div>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>
      </section>

      {/* Featured programmes */}
      <section className="border-b border-hairline">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow text-brick">Find your starting point</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
                Skills that shape tomorrow
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
                Choose a pathway, learn with practitioners and turn your ideas into work you can
                demonstrate.
              </p>
            </div>
            <Link
              to="/programs"
              className="group inline-flex items-center gap-2 text-sm font-semibold text-brick transition-colors hover:text-ember"
            >
              View all seven programmes
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {FEATURED_PROGRAMS.map((program) => {
              const Icon = program.icon;
              const data = PROGRAMS.find((item) => item.slug === program.slug);
              return (
                <article
                  key={program.slug}
                  className="group overflow-hidden rounded-2xl border border-hairline bg-card transition duration-300 hover:-translate-y-1 hover:shadow-elevated"
                >
                  <div
                    className={`relative flex h-40 items-center justify-between overflow-hidden px-6 sm:h-48 ${
                      program.tone === "brick"
                        ? "bg-brick text-white"
                        : program.tone === "ochre"
                          ? "bg-ochre text-ink"
                          : "bg-navy text-white"
                    }`}
                  >
                    <span className="absolute -right-5 -top-12 h-48 w-48 rounded-full border border-current/15" />
                    <span className="absolute -right-1 -top-6 h-36 w-36 rounded-full border border-current/15" />
                    <span className="relative font-display text-6xl font-semibold opacity-20">
                      {program.number}
                    </span>
                    <Icon className="relative mr-5 h-16 w-16" strokeWidth={1.15} />
                  </div>
                  <div className="p-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brick">
                      {data?.audience ?? "Programme"}
                    </p>
                    <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight">
                      {program.title}
                    </h3>
                    <p className="mt-3 min-h-12 text-sm leading-6 text-muted-foreground">
                      {program.description}
                    </p>
                    <Link
                      to="/programs/$slug"
                      params={{ slug: program.slug }}
                      className="group/link mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brick"
                    >
                      Explore pathway
                      <ArrowRight className="h-4 w-4 transition-transform group-hover/link:translate-x-1" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Learning process */}
      <section className="border-b border-hairline bg-cream-deep/60">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="text-center">
            <p className="eyebrow text-brick">The Nelsen Savannah approach</p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              How learning works
            </h2>
          </div>
          <ol className="mx-auto mt-12 grid max-w-5xl gap-8 md:grid-cols-3 md:gap-6">
            {[
              {
                title: "Explore",
                detail: "Browse pathways, discover your interests and find the right place to begin.",
                icon: Compass,
              },
              {
                title: "Build",
                detail: "Learn through guided practice, collaborative projects and real challenges.",
                icon: Wrench,
              },
              {
                title: "Share",
                detail: "Present your work, grow your network and take your next step.",
                icon: Share2,
              },
            ].map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="relative flex gap-5">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brick text-white shadow-ember-glow">
                    <Icon className="h-6 w-6" strokeWidth={1.7} />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brick">
                      Step 0{index + 1}
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-semibold">{step.title}</h3>
                    <p className="mt-2 max-w-xs text-sm leading-6 text-muted-foreground">
                      {step.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Vision and audience */}
      <section className="border-b border-hairline">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow text-brick">Why we exist</p>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Build skills. Open doors. Create impact.
            </h2>
            <p className="mt-5 text-base leading-8 text-muted-foreground">{ORG.mission}</p>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">{APPROACH}</p>
            <Link
              to="/contact"
              className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brick"
            >
              Connect with Nelsen Savannah
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="rounded-2xl bg-ink-deep p-7 text-on-ink-deep sm:p-10">
            <p className="eyebrow text-ochre">A place for the curious and committed</p>
            <h3 className="mt-3 font-display text-2xl font-semibold sm:text-3xl">
              Built for more than students.
            </h3>
            <p className="mt-4 max-w-xl text-sm leading-7 text-on-ink-deep/70">
              Recent graduates, career changers, working developers and designers, and educators
              can all find room to grow in the same learning community.
            </p>
            <ul className="mt-7 grid gap-3 sm:grid-cols-2">
              {WHO_SHOULD_JOIN.slice(0, 4).map((item) => (
                <li key={item} className="flex gap-3 border-t border-white/15 pt-3 text-sm leading-6">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ochre" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2030 goals */}
      <section className="border-b border-hairline">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow text-brick">The bigger picture</p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              A future we&apos;re building toward
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              Our 2030 ambitions — targets we are organising our programmes and partnerships to
              reach, not results already achieved.
            </p>
          </div>
          <dl className="mt-10 grid grid-cols-2 overflow-hidden rounded-2xl border border-hairline sm:grid-cols-3 lg:grid-cols-4">
            {GOALS_2030.slice(0, 4).map((goal) => (
              <div key={goal.label} className="border-b border-r border-hairline p-5 sm:p-7">
                <dt className="font-display text-3xl font-semibold tracking-tight text-brick sm:text-4xl">
                  {goal.value}
                </dt>
                <dd className="mt-2 text-xs leading-5 text-muted-foreground sm:text-sm">
                  {goal.label}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-ink-deep text-on-ink-deep">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-14 sm:px-8 sm:py-16 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="eyebrow text-ochre">Your next chapter starts here</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold leading-tight sm:text-4xl">
              Build something that moves you forward.
            </h2>
          </div>
          <Link
            to="/programs"
            className="group inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-ochre px-6 py-3 text-sm font-semibold text-ink transition duration-300 hover:-translate-y-0.5 hover:brightness-105"
          >
            Explore programmes
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>
    </div>
  );
}
