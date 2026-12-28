import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Bot,
  BrainCircuit,
  BriefcaseBusiness,
  Building2,
  ChartNoAxesColumn,
  Check,
  ClipboardCheck,
  Code2,
  Compass,
  Cpu,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Lightbulb,
  MessageCircle,
  Palette,
  Radio,
  School,
  Sparkles,
  Users,
} from "lucide-react";

import codingImg from "@/assets/home/learner-coding.jpg";
import relaxedImg from "@/assets/home/learner-relaxed.jpg";
import developerImg from "@/assets/home/learner-developer.jpg";
import writingImg from "@/assets/home/learner-writing.jpg";
import mentorImg from "@/assets/hero-mentorship.jpg";
import workshopImg from "@/assets/programs-workshop.jpg";
import { BrandMark } from "@/components/site/BrandMark";
import { MINI_APPS } from "@/data/mini-apps";
import { ORG, PROGRAMS } from "@/data/site";
import "@/components/site/home.css";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nelsen Savannah — Practical digital skills for Africa's next builders" },
      {
        name: "description",
        content:
          "Project-based learning and mentorship from the Nelsen Savannah Innovation Hub in Nairobi.",
      },
      { property: "og:title", content: "Nelsen Savannah" },
      {
        property: "og:description",
        content: "Discover other programmes across the Nelsen Savannah ecosystem.",
      },
    ],
  }),
  component: Index,
});

const FEATURED_PROGRAMMES = [
  ...MINI_APPS.filter((app) => app.url),
  ...MINI_APPS.filter((app) => !app.url),
].slice(0, 3);

const AUDIENCES = [
  {
    title: "Learn by building real projects",
    text: "For learners",
    to: "/learning",
    image: writingImg,
    alt: "Learner taking notes beside a laptop",
    tone: "ns-coral",
  },
  {
    title: "Mentor the next generation of builders",
    text: "For mentors",
    to: "/teach",
    image: mentorImg,
    alt: "A mentor talking with a learner",
    tone: "ns-lime",
  },
  {
    title: "Bring digital learning to your school",
    text: "For schools",
    to: "/school",
    image: workshopImg,
    alt: "Young people attending a community workshop",
    tone: "ns-lavender",
  },
] as const;

const SKILLS = [
  { label: "Software engineering", icon: Code2, color: "ns-coral" },
  { label: "Data & AI", icon: BrainCircuit, color: "ns-pink" },
  { label: "Creative design", icon: Palette, color: "ns-lime" },
  { label: "Robotics", icon: Bot, color: "ns-blue" },
  { label: "Communication", icon: MessageCircle, color: "ns-peach" },
  { label: "Problem solving", icon: Lightbulb, color: "ns-mint" },
  { label: "Research", icon: Compass, color: "ns-blue" },
  { label: "Data analysis", icon: ChartNoAxesColumn, color: "ns-lavender" },
  { label: "Automation", icon: Cpu, color: "ns-pink" },
  { label: "Entrepreneurship", icon: BriefcaseBusiness, color: "ns-lavender" },
  { label: "Collaboration", icon: Users, color: "ns-lime" },
  { label: "Leadership", icon: HeartHandshake, color: "ns-peach" },
] as const;

const PARTNERS = [
  { label: "Universities", icon: GraduationCap },
  { label: "Colleges", icon: Landmark },
  { label: "Schools", icon: School },
  { label: "Innovation hubs", icon: Lightbulb },
  { label: "Community centres", icon: Users },
  { label: "Industry partners", icon: Building2 },
] as const;

const learningSearch = { schoolId: undefined };

function Index() {
  return (
    <div className="ns-home">
      <section className="ns-container ns-hero">
        <div className="ns-hero-copy">
          <p className="ns-kicker">Nelsen Savannah Innovation Hub · Nairobi</p>
          <h1>
            Practical Digital Skills{" "}
            <br />
            for Africa&apos;s Next Builders
          </h1>
          <p className="ns-lead">
            Learn through hands-on projects, get guidance from mentors, and turn your ideas into
            solutions for your community.
          </p>
          <Link to="/learning" search={learningSearch} className="ns-button ns-button-lg">
            Get Started
          </Link>
        </div>

        <div className="ns-hero-grid">
          <Link
            to="/learning"
            search={learningSearch}
            className="ns-hero-photo ns-hero-main"
            aria-label="Explore online courses"
          >
            <img src={relaxedImg} alt="Learner working on a laptop at home" />
            <span className="ns-chat ns-chat-one">
              Learn on the web or Android, wherever you are.
              <small>Nelsen Savannah</small>
            </span>
            <span className="ns-chat ns-chat-two">
              Start with a course and build your first project.
            </span>
            <span className="ns-play">
              <BookOpen size={20} />
            </span>
          </Link>

          <div className="ns-hero-middle">
            <Link to="/programs/$slug" params={{ slug: "sela-programme" }} className="ns-hero-tile ns-lime">
              <span className="ns-avatars" aria-hidden="true">
                <img src={mentorImg} alt="" />
                <img src={relaxedImg} alt="" />
                <img src={writingImg} alt="" />
              </span>
              <span className="ns-tile-title">Guidance from mentors</span>
            </Link>
            <Link
              to="/programs/$slug"
              params={{ slug: "go-for-it-codelab" }}
              className="ns-hero-tile ns-lavender"
            >
              <span className="ns-tile-title">Every idea deserves a chance to grow</span>
              <span className="ns-sticker" aria-hidden="true">
                <Lightbulb size={30} />
              </span>
            </Link>
          </div>

          <Link
            to="/programs/$slug"
            params={{ slug: "go-for-it-codelab" }}
            className="ns-hero-photo ns-hero-side"
            aria-label="Explore Go for it Codelab"
          >
            <img src={developerImg} alt="Developer writing code with headphones on" />
            <span className="ns-heart" aria-hidden="true">
              <Code2 size={20} />
            </span>
            <span className="ns-progress-card">
              <strong>Go for it Codelab</strong>
              <span className="ns-progress-steps">
                <span>
                  <BookOpen size={15} /> Learn
                </span>
                <span>
                  <Code2 size={15} /> Build
                </span>
                <span>
                  <Check size={15} /> Share
                </span>
              </span>
              <span className="ns-progress-bars" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </span>
          </Link>
        </div>
      </section>

      <section className="ns-container ns-vision" aria-labelledby="vision-title">
        <span className="ns-round-icon ns-peach">
          <Compass size={22} />
        </span>
        <h2 id="vision-title" className="ns-vision-title">
          <strong>50,000+ Young Africans</strong>
          <span>Our goal for 2030</span>
        </h2>
        <p className="ns-small ns-vision-note">
          Working toward a connected learning community across Africa.
        </p>
        <ul className="ns-partners">
          {PARTNERS.map(({ label, icon: Icon }, i) => (
            <li key={label}>
              <span className={`ns-partner-icon ns-partner-${i}`}>
                <Icon size={25} strokeWidth={1.6} />
              </span>
              {label}
            </li>
          ))}
        </ul>
        <span className="ns-down" aria-hidden="true">
          ↓
        </span>
      </section>

      <section id="how-it-works" className="ns-container ns-section">
        <div className="ns-section-head">
          <h2>
            Skills That
            <br />
            Shape Tomorrow
          </h2>
          <p>
            <span className="ns-mini-mark" aria-hidden="true">
              <Sparkles size={14} />
            </span>
            Explore new interests, build practical projects, and share what you create with a
            community that learns together.
          </p>
          <Link to="/learning" search={learningSearch} className="ns-button">
            All courses
          </Link>
        </div>

        <div className="ns-audience-grid">
          {AUDIENCES.map((a) => {
            const content = (
              <>
                <span className="ns-audience-label">{a.text}</span>
                <span className="ns-audience-top">
                  <h3>{a.title}</h3>
                  <span className="ns-arrow">
                    <ArrowUpRight size={18} />
                  </span>
                </span>
                <span className="ns-audience-image">
                  <img src={a.image} alt={a.alt} loading="lazy" />
                </span>
              </>
            );
            return a.to === "/learning" ? (
              <Link
                key={a.to}
                to="/learning"
                search={learningSearch}
                className={`ns-audience ${a.tone}`}
              >
                {content}
              </Link>
            ) : (
              <Link key={a.to} to={a.to} className={`ns-audience ${a.tone}`}>
                {content}
              </Link>
            );
          })}
        </div>
      </section>

      <section className="ns-container ns-section ns-centered">
        <span className="ns-round-icon ns-lavender">
          <BookOpen size={21} />
        </span>
        <h2>
          Where Ideas
          <br />
          Meet Opportunity
        </h2>
        <p className="ns-section-intro">
          Build the technical and creative skills to solve real problems.
        </p>
        <ul className="ns-skills">
          {SKILLS.map(({ label, icon: Icon, color }) => (
            <li key={label}>
              <Link to="/learning" search={learningSearch}>
                <span className={`ns-skill-icon ${color}`}>
                  <Icon size={21} />
                </span>
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="ns-container ns-section" aria-labelledby="other-programmes-title">
        <div className="ns-section-head ns-other-head">
          <h2 id="other-programmes-title">Other programmes</h2>
          <p>Discover more of the programmes connected to the Nelsen Savannah ecosystem.</p>
          <Link to="/programs" className="ns-button">
            View all <ArrowRight size={16} />
          </Link>
        </div>
        <ul className="ns-other-grid">
          {FEATURED_PROGRAMMES.map((app, i) => {
            const content = (
              <>
                <img src={app.image} alt="" width={72} height={72} loading="lazy" />
                <span className="ns-other-name">{app.name}</span>
                <span className="ns-other-status">
                  {app.url ? "Open" : "Coming soon"}
                  {app.url && <ArrowUpRight size={15} />}
                </span>
              </>
            );
            const tone = ["ns-coral", "ns-lime", "ns-lavender"][i];
            return (
              <li key={app.id}>
                {app.url ? (
                  <a href={app.url} target="_blank" rel="noreferrer" className={`ns-other-card ${tone}`}>
                    {content}
                  </a>
                ) : (
                  <div className={`ns-other-card ${tone}`}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="ns-container ns-section ns-experience">
        <div className="ns-experience-copy">
          <h2>
            Learn, Build,
            <br />
            and Create
            <br />
            Impact
          </h2>
          <p>
            Bring online lessons, live sessions, and mentorship together. Find a learning path that
            fits you or your school.
          </p>
          <Link to="/contact" search={{ intent: undefined }} className="ns-button">
            Connect with us
          </Link>
        </div>

        <div className="ns-bento">
          <Link to="/events" className="ns-bento-photo">
            <img src={workshopImg} alt="Facilitator leading a youth workshop" loading="lazy" />
            <span className="ns-bento-overlay" />
            <span className="ns-bento-photo-copy">
              <strong>
                Live sessions and
                <br />
                community workshops
              </strong>
              <span>See upcoming events</span>
            </span>
            <span className="ns-event-chip">
              <Radio size={16} /> Online and in person
            </span>
          </Link>

          <Link to="/learning/coursework" search={learningSearch} className="ns-bento-card ns-lime">
            <h3>Feedback that helps you grow</h3>
            <span className="ns-floating ns-floating-a" aria-hidden="true">
              <ClipboardCheck size={25} />
            </span>
            <span className="ns-floating ns-floating-b" aria-hidden="true">
              <MessageCircle size={21} />
            </span>
            <p>Submit coursework and learn from your mentor&apos;s feedback.</p>
          </Link>

          <Link to="/learning/certificates" search={learningSearch} className="ns-bento-card ns-lavender">
            <h3>Show what you&apos;ve achieved</h3>
            <span className="ns-award" aria-hidden="true">
              <Award size={65} strokeWidth={1.5} />
            </span>
            <p>Earn certificates as you complete your learning tracks.</p>
          </Link>
        </div>
      </section>

      <section className="ns-container ns-section ns-pathways">
        <div className="ns-centered">
          <h2>Find your learning pathway</h2>
          <p className="ns-section-intro">
            Four programmes from our innovation hub, for different interests and ambitions.
          </p>
        </div>
        <div className="ns-pathway-grid">
          {PROGRAMS.map((p, i) => (
            <Link
              key={p.slug}
              to="/programs/$slug"
              params={{ slug: p.slug }}
              className={`ns-pathway ${["ns-coral", "ns-lime", "ns-lavender", "ns-blue"][i % 4]}`}
            >
              <span className="ns-pathway-top">
                <span>{p.audience}</span>
                <ArrowUpRight size={18} />
              </span>
              <h3>{p.title}</h3>
              <p>{p.blurb}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="ns-container ns-community">
        <div className="ns-ribbon ns-ribbon-left" aria-hidden="true">
          <span className="ns-ribbon-start">
            <BookOpen size={25} />
          </span>
          <span className="ns-ribbon-end">
            <Users size={23} />
          </span>
        </div>
        <div className="ns-ribbon ns-ribbon-right" aria-hidden="true">
          <span className="ns-ribbon-start">
            <GraduationCap size={25} />
          </span>
          <span className="ns-ribbon-end">
            <Code2 size={23} />
          </span>
        </div>
        <span className="ns-orbit ns-orbit-1" aria-hidden="true" />
        <span className="ns-orbit ns-orbit-2" aria-hidden="true" />
        <span className="ns-orbit ns-orbit-3" aria-hidden="true" />
        <span className="ns-orbit ns-orbit-4" aria-hidden="true" />
        <div className="ns-community-copy">
          <span className="ns-avatars" aria-hidden="true">
            <img src={codingImg} alt="" loading="lazy" />
            <img src={mentorImg} alt="" loading="lazy" />
            <img src={relaxedImg} alt="" loading="lazy" />
          </span>
          <h2>
            Join Our Learning
            <br />
            Community
          </h2>
          <p>
            Whether you&apos;re starting out, changing careers, or helping others learn, there&apos;s
            a place for you at Nelsen Savannah.
          </p>
          <Link to="/contact" search={{ intent: "learner" }} className="ns-button">
            Join Nelsen Savannah
          </Link>
        </div>
      </section>

      <div className="ns-container ns-footer">
        <div className="ns-footer-grid">
          <div className="ns-footer-brand">
            <Link to="/" aria-label="Nelsen Savannah — home">
              <BrandMark />
            </Link>
            <p>{ORG.about}</p>
          </div>
          <div>
            <h3>Learn</h3>
            <Link to="/learning" search={learningSearch}>Courses</Link>
            <Link to="/programs">Other programmes</Link>
            <Link to="/learning/certificates" search={learningSearch}>Certificates</Link>
            <Link to="/teach">For mentors</Link>
          </div>
          <div>
            <h3>Community</h3>
            <Link to="/events">Events</Link>
            <Link to="/blogs">Blogs</Link>
            <Link to="/school">For schools</Link>
            <Link to="/contact" search={{ intent: "facilitator" }}>Become a mentor</Link>
          </div>
          <div>
            <h3>Get in touch</h3>
            <span>{ORG.location}</span>
            <a href={`mailto:${ORG.email}`}>{ORG.email}</a>
            <Link to="/contact" search={{ intent: undefined }}>Contact us</Link>
            <Link to="/login" search={{ next: undefined }}>Sign in</Link>
          </div>
        </div>
        <div className="ns-footer-bottom">
          <span>© {new Date().getFullYear()} {ORG.legal}</span>
          <nav aria-label="Legal policies">
            <Link to="/privacy-policy">Privacy Policy</Link>
            <Link to="/refund-policy">Refund Policy</Link>
            <Link to="/shipping-policy">Shipping Policy</Link>
          </nav>
        </div>
      </div>
    </div>
  );
}
