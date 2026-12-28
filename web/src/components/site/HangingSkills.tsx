import { useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bot,
  BrainCircuit,
  BriefcaseBusiness,
  ChartNoAxesColumn,
  Code2,
  Compass,
  Cpu,
  HeartHandshake,
  Lightbulb,
  MessageCircle,
  Palette,
  Pause,
  Play,
  Sparkles,
  Users,
} from "lucide-react";

const GROUPS = [
  {
    title: "Build technology",
    skills: [
      { label: "Software engineering", icon: Code2, color: "ns-coral" },
      { label: "Data & AI", icon: BrainCircuit, color: "ns-lavender" },
      { label: "Robotics", icon: Bot, color: "ns-blue" },
      { label: "Automation", icon: Cpu, color: "ns-mint" },
    ],
  },
  {
    title: "Explore ideas",
    skills: [
      { label: "Creative design", icon: Palette, color: "ns-lime" },
      { label: "Problem solving", icon: Lightbulb, color: "ns-peach" },
      { label: "Research", icon: Compass, color: "ns-blue" },
      { label: "Data analysis", icon: ChartNoAxesColumn, color: "ns-lavender" },
    ],
  },
  {
    title: "Grow together",
    skills: [
      { label: "Communication", icon: MessageCircle, color: "ns-peach" },
      { label: "Entrepreneurship", icon: BriefcaseBusiness, color: "ns-coral" },
      { label: "Collaboration", icon: Users, color: "ns-lime" },
      { label: "Leadership", icon: HeartHandshake, color: "ns-pink" },
    ],
  },
] as const;

export function HangingSkills() {
  const [paused, setPaused] = useState(false);

  return (
    <div className={`ns-sky ${paused ? "ns-sky-paused" : ""}`}>
      <span className="ns-sky-spark ns-sky-spark-1" aria-hidden="true"><Sparkles size={20} /></span>
      <span className="ns-sky-spark ns-sky-spark-2" aria-hidden="true"><Sparkles size={16} /></span>
      <span className="ns-sky-spark ns-sky-spark-3" aria-hidden="true"><Sparkles size={18} /></span>

      <div className="ns-cloud-groups">
        {GROUPS.map((group, groupIndex) => (
          <div className={`ns-cloud-group ns-cloud-group-${groupIndex}`} key={group.title}>
            <div className="ns-cloud">
              <svg viewBox="0 0 360 140" aria-hidden="true" focusable="false">
                <path d="M55 124C23 124 8 105 13 84C17 65 34 54 55 55C61 28 91 14 119 27C139 2 187-1 211 23C238 8 273 22 284 47C315 40 344 57 346 82C349 108 328 124 301 124Z" />
              </svg>
              <h3>{group.title}</h3>
            </div>
            <div className="ns-cloud-strands">
              {[0, 1].map((column) => (
                <ul
                  className="ns-skill-strand"
                  key={column}
                  style={
                    {
                      "--swing-duration": `${4.2 + groupIndex * 0.7 + column * 0.9}s`,
                      "--swing-delay": `${-1.3 * (groupIndex + column * 2)}s`,
                    } as CSSProperties
                  }
                >
                  {[column, column + 2].map((index) => {
                    const { label, icon: Icon, color } = group.skills[index];
                    return (
                      <li key={label}>
                        <span className="ns-skill-string" aria-hidden="true" />
                        <Link
                          to="/learning"
                          search={{ schoolId: undefined }}
                          className="ns-hanging-skill"
                        >
                          <span className={`ns-hanging-icon ${color}`}>
                            <Icon size={23} />
                          </span>
                          <span className="ns-hanging-label">{label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ))}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="ns-sky-toggle"
        onClick={() => setPaused((value) => !value)}
        aria-pressed={paused}
      >
        {paused ? <Play size={13} /> : <Pause size={13} />}
        {paused ? "Resume animation" : "Pause animation"}
      </button>
    </div>
  );
}
