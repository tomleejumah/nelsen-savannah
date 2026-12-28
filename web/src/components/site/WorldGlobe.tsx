import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BookOpen,
  Code2,
  Globe2,
  HeartHandshake,
  Minus,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from "lucide-react";

import codingImg from "@/assets/home/learner-coding.jpg";
import writingImg from "@/assets/home/learner-writing.jpg";
import mentorImg from "@/assets/hero-mentorship.jpg";
import {
  MODES,
  PLACES,
  inRegion,
  type ConnectionMode,
  type RegionFilter,
} from "./world-globe-data";
import type { GlobeState } from "./world-globe-renderer";
import "./world-globe.css";

const REGIONS: { id: RegionFilter; label: string; lon: number; lat: number; zoom: number }[] = [
  { id: "all", label: "Whole world", lon: 30, lat: 8, zoom: 1 },
  { id: "kenya", label: "Kenya", lon: 37.5, lat: -1.5, zoom: 2.6 },
  { id: "africa", label: "Africa", lon: 20, lat: 2, zoom: 1.35 },
  { id: "world", label: "Beyond Africa", lon: 0, lat: 25, zoom: 1 },
];

const MODE_ICONS = {
  learn: BookOpen,
  mentor: HeartHandshake,
  build: Code2,
};
const MODE_IMAGES = {
  learn: writingImg,
  mentor: mentorImg,
  build: codingImg,
};

export function WorldGlobe() {
  const [selected, setSelected] = useState("nairobi");
  const [region, setRegion] = useState<RegionFilter>("all");
  const [mode, setMode] = useState<ConnectionMode>("learn");
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const state = useRef<GlobeState>({
    lon: 30,
    lat: 8,
    zoom: 1,
    target: null,
    velocity: 0,
    paused: false,
    hovering: false,
    holdUntil: 0,
    selected: "nairobi",
    region: "all",
    mode: "learn",
  });

  const focus = useCallback((lon: number, lat: number, zoom: number) => {
    const s = state.current;
    s.velocity = 0;
    s.target = { lon, lat, zoom };
    s.holdUntil = performance.now() + 6000;
  }, []);

  const selectPlace = useCallback(
    (id: string) => {
      const place = PLACES.find((p) => p.id === id);
      if (!place) return;
      setSelected(id);
      state.current.selected = id;
      const zoom =
        place.region === "kenya" && id !== "nairobi"
          ? Math.max(state.current.zoom, 2.2)
          : state.current.zoom;
      focus(place.coords[0], place.coords[1], zoom);
      if (state.current.target && id !== "nairobi") {
        state.current.target.showConnection = true;
      }
    },
    [focus],
  );

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    let started = false;

    const start = () => {
      if (started) return;
      started = true;
      import("./world-globe-renderer")
        .then(({ mountGlobe }) => {
          if (disposed) return;
          cleanup = mountGlobe(canvas, markers.current, state.current, selectPlace);
          setStatus("ready");
        })
        .catch(() => {
          if (!disposed) setStatus("error");
        });
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          start();
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(stage);
    return () => {
      disposed = true;
      observer.disconnect();
      cleanup?.();
    };
  }, [selectPlace]);

  const changeRegion = (id: RegionFilter) => {
    const next = REGIONS.find((r) => r.id === id);
    if (!next) return;
    setRegion(id);
    state.current.region = id;
    const current = PLACES.find((p) => p.id === state.current.selected);
    if (current && !inRegion(current, id)) {
      setSelected("nairobi");
      state.current.selected = "nairobi";
    }
    focus(next.lon, next.lat, next.zoom);
  };

  const changeMode = (next: ConnectionMode) => {
    setMode(next);
    state.current.mode = next;
  };

  const zoomBy = (delta: number) => {
    const s = state.current;
    const base = s.target ?? s;
    focus(base.lon, base.lat, Math.max(0.8, Math.min(3, base.zoom + delta)));
  };

  const reset = () => {
    setRegion("all");
    setSelected("nairobi");
    state.current.region = "all";
    state.current.selected = "nairobi";
    focus(30, 8, 1);
  };

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    state.current.paused = next;
  };

  const place = PLACES.find((p) => p.id === selected) ?? PLACES[0]!;
  const currentMode = MODES[mode];
  const ModeIcon = MODE_ICONS[mode];

  return (
    <section id="world" className="ns-container ns-section ns-world" aria-labelledby="world-title">
      <div className="ns-world-panel">
        <div className="ns-world-heading">
          <div>
            <p className="ns-world-kicker">
              <Globe2 size={16} /> Our connected learning community
            </p>
            <h2 id="world-title">
              Rooted in Nairobi.
              <br />
              <span>Connected to the world.</span>
            </h2>
          </div>
          <p>
            Ideas grow when people connect. Spin the globe and explore how learning, mentorship, and
            collaboration can travel from Kenya across Africa and beyond.
          </p>
        </div>

        <div className="ns-world-toolbar">
          <div className="ns-world-regions" role="group" aria-label="Explore a region">
            {REGIONS.map((r) => (
              <button
                type="button"
                key={r.id}
                aria-pressed={region === r.id}
                onClick={() => changeRegion(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="ns-world-modes" role="group" aria-label="Type of connection">
            {(Object.keys(MODES) as ConnectionMode[]).map((key) => {
              const Icon = MODE_ICONS[key];
              return (
                <button
                  type="button"
                  key={key}
                  aria-pressed={mode === key}
                  style={mode === key ? { background: MODES[key].fill } : undefined}
                  onClick={() => changeMode(key)}
                >
                  <Icon size={15} />
                  {MODES[key].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ns-world-layout">
          <div className="ns-world-map">
            <div className="ns-globe-message">
              <span style={{ background: currentMode.fill }}>
                <ModeIcon size={16} />
              </span>
              {currentMode.message}
            </div>
            <div className="ns-globe-stage" ref={stageRef}>
              <canvas
                ref={canvasRef}
                className="ns-globe-canvas"
                tabIndex={0}
                role="img"
                aria-label="Interactive world globe. Drag or use the arrow keys to rotate. Use plus and minus to zoom."
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") state.current.hovering = true;
                }}
                onPointerLeave={() => {
                  state.current.hovering = false;
                }}
              />
              <div className="ns-globe-markers">
                {PLACES.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    ref={(el) => {
                      if (el) markers.current.set(p.id, el);
                      else markers.current.delete(p.id);
                    }}
                    className={`ns-globe-marker ${p.id === "nairobi" ? "is-home" : ""} ${
                      p.id === selected ? "is-selected" : ""
                    }`}
                    style={{ display: "none" }}
                    aria-label={`Explore ${p.city}, ${p.country}`}
                    aria-pressed={p.id === selected}
                    onClick={() => selectPlace(p.id)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") state.current.hovering = true;
                    }}
                    onPointerLeave={() => {
                      state.current.hovering = false;
                    }}
                  >
                    <span className="ns-globe-pin" />
                    <span className="ns-globe-label">{p.city}</span>
                  </button>
                ))}
              </div>
              {status !== "ready" && (
                <div className="ns-globe-status" role="status">
                  {status === "loading"
                    ? "Loading the globe…"
                    : "The globe could not load. You can still explore the locations below."}
                </div>
              )}
            </div>

            <div className="ns-globe-controls">
              <span className="ns-globe-hint">
                <Move size={14} /> Drag to rotate
              </span>
              <div>
                <button type="button" onClick={() => zoomBy(-0.4)} aria-label="Zoom out">
                  <Minus size={16} />
                </button>
                <button type="button" onClick={() => zoomBy(0.4)} aria-label="Zoom in">
                  <Plus size={16} />
                </button>
                <button type="button" onClick={reset} aria-label="Reset globe">
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={togglePause}
                  aria-label={paused ? "Resume globe rotation" : "Pause globe rotation"}
                  aria-pressed={paused}
                >
                  {paused ? <Play size={15} /> : <Pause size={15} />}
                </button>
              </div>
            </div>
          </div>

          <article className="ns-world-detail" aria-live="polite" aria-atomic="true">
            <div className="ns-world-detail-image">
              <img src={MODE_IMAGES[mode]} alt="" loading="lazy" />
              <span>{place.id === "nairobi" ? "Our home" : "Explore the possibilities"}</span>
            </div>
            <div className="ns-world-detail-body">
              <p className="ns-world-route">
                {place.id === "nairobi"
                  ? "Kenya"
                  : `Nairobi → ${place.country === "United States of America" ? "United States" : place.country}`}
              </p>
              <h3>{place.city}</h3>
              <p className="ns-world-description">{place.description}</p>
              <ul className="ns-world-tags">
                {currentMode.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
              {mode === "learn" ? (
                <Link to="/learning" search={{ schoolId: undefined }} className="ns-button">
                  Start learning <ArrowUpRight size={16} />
                </Link>
              ) : mode === "mentor" ? (
                <Link to="/teach" className="ns-button">
                  Explore mentorship <ArrowUpRight size={16} />
                </Link>
              ) : (
                <Link
                  to="/programs/$slug"
                  params={{ slug: "go-for-it-codelab" }}
                  className="ns-button"
                >
                  Build a project <ArrowUpRight size={16} />
                </Link>
              )}
            </div>
          </article>
        </div>

        <div className="ns-world-destinations" role="group" aria-label="Choose a location">
          {PLACES.filter((p) => inRegion(p, region)).map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={p.id === selected}
              onClick={() => selectPlace(p.id)}
            >
              {p.id === "nairobi" && <span className="ns-world-home-dot" aria-hidden="true" />}
              {p.city}
            </button>
          ))}
        </div>
        <p className="ns-world-footnote">
          Based in Nairobi, Kenya. Other locations and connections illustrate our vision for a
          connected learning community.
        </p>
      </div>
    </section>
  );
}
