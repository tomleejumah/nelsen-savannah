import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Compass,
  GraduationCap,
  Share2,
  Wrench,
  Users,
} from "lucide-react";

import heroImg from "@/assets/gallery-learners.jpg";
<<<<<<< ours
=======
import brandImg from "@/assets/hero-brand.jpg";
import mentorImg from "@/assets/hero-mentorship.jpg";
import workshopImg from "@/assets/programs-workshop.jpg";
>>>>>>> theirs
import { MINI_APPS } from "@/data/mini-apps";
import {
  APPROACH,
  FACILITATORS,
  GOALS_2030,
  ORG,
  WHO_SHOULD_JOIN,
} from "@/data/site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nelsen Savannah — Practical digital skills for Africa's next builders" },
      {
        name: "description",
        content:
          "Seven mini apps bringing digital tools together in the Nelsen Savannah ecosystem.",
      },
      { property: "og:title", content: "Nelsen Savannah" },
      {
        property: "og:description",
        content:
          "Seven mini apps bringing digital tools together in the Nelsen Savannah ecosystem.",
      },
    ],
  }),
  component: Index,
});

const AUDIENCES = [
  { title: "For learners", text: "Pick a course, build a project and show your work.", to: "/learning", image: workshopImg, tone: "bg-ochre/30" },
  { title: "For mentors", text: "Teach, guide and run live sessions.", to: "/teach", image: mentorImg, tone: "bg-brick/15" },
  { title: "For schools", text: "Manage your students and courses in one place.", to: "/school", image: brandImg, tone: "bg-cream-deep" },
] as const;

function Photo({ src, alt, caption, className }: { src: string; alt: string; caption: string; className: string }) {
  return (
    <figure className={`relative overflow-hidden rounded-3xl ${className}`}>
      <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" />
      <figcaption className="absolute bottom-4 left-4 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">{caption}</figcaption>
    </figure>
  );
}

function Index() {
  return (
    <div className="overflow-hidden bg-cream text-ink">
      {/* Hero */}
<<<<<<< ours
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
              A growing collection of digital tools, connected through one home.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/programs"
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-ember-gradient px-6 py-3 text-sm font-semibold text-maroon-foreground shadow-ember-glow transition duration-300 hover:-translate-y-0.5 hover:opacity-95"
              >
                Explore mini apps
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
=======
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-32 sm:px-8 sm:pt-40">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="font-display text-5xl font-semibold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            Practical digital skills for Africa&apos;s next builders.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground">
            Project-based learning and mentorship from our innovation hub in Nairobi.
          </p>
          <Link to="/learning" search={{ schoolId: undefined }} className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-brick px-7 font-semibold text-white">
            Start learning <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
>>>>>>> theirs

        <div className="mt-12 grid auto-rows-[13rem] gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Photo src={heroImg} alt="Learners working on projects" caption="Learn by building" className="row-span-2 lg:col-span-2" />
          <Link to="/learning" search={{ schoolId: undefined }} className="flex flex-col justify-between rounded-3xl bg-ochre p-6 text-ink">
            <GraduationCap className="h-8 w-8" />
            <span className="font-display text-2xl font-semibold leading-tight">Courses with certificates</span>
          </Link>
          <Photo src={mentorImg} alt="A mentor talking with a learner" caption="Guided by mentors" className="row-span-2" />
          <Link to="/events" className="flex flex-col justify-between rounded-3xl bg-ink-deep p-6 text-on-ink-deep">
            <Users className="h-8 w-8 text-ochre" />
            <span className="font-display text-2xl font-semibold leading-tight">Events and community</span>
          </Link>
        </div>

        <div className="mt-20 grid gap-4 md:grid-cols-3">
          {AUDIENCES.map((a) => (
            <Link key={a.title} to={a.to} className={`group flex flex-col overflow-hidden rounded-3xl ${a.tone}`}>
              <div className="p-6">
                <h2 className="font-display text-2xl font-semibold leading-tight">{a.title}</h2>
                <p className="mt-2 text-sm leading-6 opacity-80">{a.text}</p>
              </div>
              <img src={a.image} alt="" loading="lazy" className="mt-auto h-52 w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </Link>
          ))}
        </div>
      </section>

      {/* Mini apps */}
      <section className="border-y border-hairline">
        <div className="mx-auto max-w-6xl px-5 py-16 text-center sm:px-8">
          <h2 className="font-display text-3xl font-semibold sm:text-4xl">One home, {MINI_APPS.length} mini apps</h2>
          <ul className="mt-10 flex flex-wrap justify-center gap-4">
            {MINI_APPS.map((app) => {
              const tile = (
                <>
                  <img src={app.image} alt="" width={64} height={64} className="h-16 w-16 rounded-2xl" />
                  <span className="mt-3 text-sm font-semibold">{app.name}</span>
                  <span className="text-xs text-muted-foreground">{app.url ? "Open" : "Coming soon"}</span>
                </>
              );
              const box = "flex w-36 flex-col items-center rounded-2xl border border-hairline bg-card p-4";
              return (
                <li key={app.id}>
                  {app.url ? (
                    <a href={app.url} target="_blank" rel="noreferrer" className={`${box} hover:border-brick`}>{tile}</a>
                  ) : (
                    <div className={box}>{tile}</div>
                  )}
                </li>
              );
            })}
          </ul>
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
                search={{ intent: undefined }}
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
              Our 2030 ambitions — targets we are organising our learning ecosystem and partnerships to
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
            Explore mini apps
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>
    </div>
  );
}
