import {
  geoContains,
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoOrthographic,
  geoPath,
} from "d3-geo";
import type { Feature, GeometryObject, LineString, MultiPolygon } from "geojson";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import atlas from "world-atlas/countries-110m.json";

import {
  MODES,
  PLACES,
  inRegion,
  type ConnectionMode,
  type Coords,
  type RegionFilter,
} from "./world-globe-data";

export type GlobeState = {
  lon: number;
  lat: number;
  zoom: number;
  target: { lon: number; lat: number; zoom: number; showConnection?: boolean } | null;
  velocity: number;
  paused: boolean;
  hovering: boolean;
  holdUntil: number;
  selected: string;
  region: RegionFilter;
  mode: ConnectionMode;
};

const topology = atlas as unknown as Topology<{
  countries: GeometryCollection<{ name: string }>;
  land: GeometryCollection;
}>;
const countries = feature(topology, topology.objects.countries).features as Feature<
  GeometryObject,
  { name: string }
>[];
const land = feature(topology, topology.objects.land) as unknown as Feature<MultiPolygon>;
const borders = mesh(topology, topology.objects.countries, (a, b) => a !== b);
const graticule = geoGraticule10();

const AFRICA = new Set([
  "Tanzania",
  "W. Sahara",
  "Dem. Rep. Congo",
  "Somalia",
  "Kenya",
  "Sudan",
  "Chad",
  "South Africa",
  "Lesotho",
  "Zimbabwe",
  "Botswana",
  "Namibia",
  "Senegal",
  "Mali",
  "Mauritania",
  "Benin",
  "Niger",
  "Nigeria",
  "Cameroon",
  "Togo",
  "Ghana",
  "Côte d'Ivoire",
  "Guinea",
  "Guinea-Bissau",
  "Liberia",
  "Sierra Leone",
  "Burkina Faso",
  "Central African Rep.",
  "Congo",
  "Gabon",
  "Eq. Guinea",
  "Zambia",
  "Malawi",
  "Mozambique",
  "eSwatini",
  "Angola",
  "Burundi",
  "Madagascar",
  "Gambia",
  "Tunisia",
  "Algeria",
  "Morocco",
  "Egypt",
  "Libya",
  "Ethiopia",
  "Djibouti",
  "Eritrea",
  "Somaliland",
  "Uganda",
  "Rwanda",
  "S. Sudan",
]);

const AFRICAN_COLORS = ["#dcfb68", "#ffb39f", "#c6b8ff", "#aee8cc", "#ffd7a8", "#f4c6f5"];
const WORLD_COLORS = ["#f9e2fa", "#d9f5e9", "#ffe6d8", "#e4dcff", "#f3f7c9", "#ffd9cf"];

const countryColors = countries.map((country, i) => {
  const palette = AFRICA.has(country.properties.name) ? AFRICAN_COLORS : WORLD_COLORS;
  return palette[(i * 5 + Math.floor(i / 3)) % palette.length] ?? "#ffe6d8";
});

// Reuse the dotted texture of the original Kenya map on an evenly spaced sphere.
const dots: Coords[] = [];
const DOT_COUNT = 6500;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < DOT_COUNT; i++) {
  const y = 1 - (2 * (i + 0.5)) / DOT_COUNT;
  const lat = (Math.asin(y) * 180) / Math.PI;
  const lon = (((i * goldenAngle) % (2 * Math.PI)) * 180) / Math.PI - 180;
  if (lat > -60 && geoContains(land, [lon, lat])) dots.push([lon, lat]);
}

const home = PLACES[0]!;
type Vector = [number, number, number];

function toVector([lon, lat]: Coords): Vector {
  const l = (lon * Math.PI) / 180;
  const p = (lat * Math.PI) / 180;
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
}

function toCoords(v: Vector): Coords {
  const length = Math.hypot(...v);
  return [(Math.atan2(v[1], v[0]) * 180) / Math.PI, (Math.asin(v[2] / length) * 180) / Math.PI];
}

const routes = PLACES.slice(1).map((place) => {
  const base = geoInterpolate(home.coords, place.coords);
  const distance = geoDistance(home.coords, place.coords);
  const a = toVector(home.coords);
  const b = toVector(place.coords);
  const cross: Vector = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const length = Math.hypot(...cross) || 1;
  const normal = cross.map((v) => v / length) as Vector;
  // Bend connections northward for a consistent, readable arc.
  if (normal[2] < 0) {
    normal[0] *= -1;
    normal[1] *= -1;
    normal[2] *= -1;
  }
  const bend = Math.min(0.22, 0.025 + distance * 0.1);
  const interpolate = (t: number): Coords => {
    const v = toVector(base(t));
    const offset = Math.sin(Math.PI * t) * bend;
    return toCoords([
      v[0] + normal[0] * offset,
      v[1] + normal[1] * offset,
      v[2] + normal[2] * offset,
    ]);
  };
  const line: LineString = {
    type: "LineString",
    coordinates: Array.from({ length: 65 }, (_, i) => interpolate(i / 64)),
  };
  return { place, interpolate, distance, line };
});

const RAD = Math.PI / 180;

export function normalizeAngle(angle: number) {
  return ((((angle + 180) % 360) + 360) % 360) - 180;
}

export function mountGlobe(
  canvas: HTMLCanvasElement,
  markers: Map<string, HTMLButtonElement>,
  state: GlobeState,
  onSelect: (id: string) => void,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const projection = geoOrthographic().clipAngle(90).precision(0.5);
  const path = geoPath(projection, ctx);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let dpr = 1;
  let frame = 0;
  let visible = true;
  let previous = performance.now();
  let animationTime = 0;

  let drag: {
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null = null;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible && !frame) {
      previous = performance.now();
      frame = requestAnimationFrame(draw);
    }
  });
  intersection.observe(canvas);

  function project(coords: Coords, altitude = 1) {
    const lon = (coords[0] - state.lon) * RAD;
    const lat = coords[1] * RAD;
    const lat0 = state.lat * RAD;
    const x = Math.cos(lat) * Math.sin(lon);
    const y = Math.cos(lat0) * Math.sin(lat) - Math.sin(lat0) * Math.cos(lat) * Math.cos(lon);
    const z = Math.sin(lat0) * Math.sin(lat) + Math.cos(lat0) * Math.cos(lat) * Math.cos(lon);
    const radius = projection.scale();
    return {
      x: width / 2 + radius * x * altitude,
      y: height / 2 - radius * y * altitude,
      z,
      visible: z >= 0 || (x * x + y * y) * altitude * altitude > 1,
    };
  }

  function draw(now: number) {
    frame = 0;
    const dt = Math.min(64, now - previous);
    previous = now;
    const reduced = motion.matches;

    if (state.target) {
      const target = state.target;
      if (target.showConnection) {
        const destination: Coords = [target.lon, target.lat];
        const distance = geoDistance(home.coords, destination);
        if (distance > 0.35) {
          // Keep both ends of a long connection in view.
          const view = geoInterpolate(home.coords, destination)(distance > 2.6 ? 0.5 : 0.65);
          target.lon = view[0];
          target.lat = view[1];
        }
        target.showConnection = false;
      }
      const dLon = normalizeAngle(target.lon - state.lon);
      const dLat = target.lat - state.lat;
      const dZoom = target.zoom - state.zoom;
      const ease = reduced ? 1 : 1 - Math.exp(-dt / 180);
      state.lon = normalizeAngle(state.lon + dLon * ease);
      state.lat += dLat * ease;
      state.zoom += dZoom * ease;
      if (Math.abs(dLon) < 0.1 && Math.abs(dLat) < 0.1 && Math.abs(dZoom) < 0.002) {
        state.lon = target.lon;
        state.lat = target.lat;
        state.zoom = target.zoom;
        state.target = null;
      }
    } else if (!drag) {
      if (Math.abs(state.velocity) > 0.01 && !reduced) {
        state.lon = normalizeAngle(state.lon + (state.velocity * dt) / 16);
        state.velocity *= Math.pow(0.92, dt / 16);
      } else if (!state.paused && !state.hovering && !reduced && now > state.holdUntil) {
        state.lon = normalizeAngle(state.lon + dt * 0.009);
      }
    }

    if (!reduced && !state.paused) animationTime += dt;

    if (width > 0 && height > 0) render();

    if (visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function render() {
    if (!ctx) return;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.39 * state.zoom;
    projection.translate([cx, cy]).scale(radius).rotate([-state.lon, -state.lat]);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const mode = MODES[state.mode];
    const selected = PLACES.find((p) => p.id === state.selected) ?? home;

    // Decorative orbit behind the globe.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = "rgba(23,23,23,0.18)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.22, radius * 0.43, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const ocean = ctx.createRadialGradient(
      cx - radius * 0.35,
      cy - radius * 0.4,
      radius * 0.1,
      cx,
      cy,
      radius,
    );
    ocean.addColorStop(0, "#ffffff");
    ocean.addColorStop(0.65, "#edf4ff");
    ocean.addColorStop(1, "#c5d9fa");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = ocean;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.beginPath();
    path(graticule);
    ctx.strokeStyle = "rgba(70,90,140,0.13)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    countries.forEach((country, i) => {
      ctx.beginPath();
      path(country);
      ctx.fillStyle =
        country.properties.name === selected.country
          ? selected.id === "nairobi"
            ? "#ff9e85"
            : mode.fill
          : (countryColors[i] ?? "#ffe6d8");
      ctx.fill();
    });

    ctx.beginPath();
    path(borders);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Batch dots into a few depth groups for performance.
    const groups = [new Path2D(), new Path2D(), new Path2D()];
    const dotSize = Math.max(0.65, Math.min(width, height) / 620);
    for (const dot of dots) {
      const p = project(dot);
      if (p.z <= 0) continue;
      const group = groups[p.z > 0.6 ? 2 : p.z > 0.25 ? 1 : 0]!;
      const r = dotSize * (0.65 + p.z * 0.45) * Math.sqrt(state.zoom);
      group.moveTo(p.x + r, p.y);
      group.arc(p.x, p.y, r, 0, Math.PI * 2);
    }
    groups.forEach((group, i) => {
      ctx.fillStyle = `rgba(23,23,23,${[0.1, 0.17, 0.24][i]})`;
      ctx.fill(group);
    });

    const shade = ctx.createRadialGradient(
      cx - radius * 0.25,
      cy - radius * 0.3,
      radius * 0.45,
      cx,
      cy,
      radius,
    );
    shade.addColorStop(0, "rgba(23,23,23,0)");
    shade.addColorStop(1, "rgba(35,30,80,0.18)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(23,23,23,0.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const ordered = [...routes].sort(
      (a, b) => Number(a.place.id === state.selected) - Number(b.place.id === state.selected),
    );
    ordered.forEach((route) => {
      const index = PLACES.indexOf(route.place);
      if (!inRegion(route.place, state.region)) return;
      const active = state.selected === "nairobi" || state.selected === route.place.id;
      ctx.save();
      ctx.globalAlpha = active ? 0.95 : 0.22;
      ctx.strokeStyle = mode.color;
      ctx.lineWidth = route.place.id === state.selected ? 2.8 : active ? 1.8 : 1.2;
      ctx.lineCap = "round";
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -animationTime / 65;
      ctx.beginPath();
      path(route.line);
      ctx.stroke();
      ctx.setLineDash([]);

      if (active) {
        const duration = 2200 + route.distance * 1000;
        const t = (animationTime / duration + index * 0.173) % 1;
        const p = project(route.interpolate(t));
        if (p.visible) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, width < 400 ? 3 : 4, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = mode.color;
          ctx.stroke();
        }
      }
      ctx.restore();
    });

    // Front half of the orbit, with a small travelling satellite.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = "rgba(23,23,23,0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.22, radius * 0.43, 0, 0, Math.PI);
    ctx.stroke();
    const orbit = animationTime / 7000;
    const sx = Math.cos(orbit) * radius * 1.22;
    const sy = Math.sin(orbit) * radius * 0.43;
    if (Math.sin(orbit) >= 0 || sx * sx + sy * sy > radius * radius) {
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = mode.fill;
      ctx.fill();
      ctx.strokeStyle = "#171717";
      ctx.stroke();
    }
    ctx.restore();

    type Box = { x: number; y: number; w: number; h: number };
    const occupied: Box[] = [];
    const priority = [...PLACES].sort((a, b) => {
      const rank = (id: string) => (id === state.selected ? 0 : id === "nairobi" ? 1 : 2);
      return rank(a.id) - rank(b.id);
    });

    for (const place of priority) {
      const el = markers.get(place.id);
      if (!el) continue;
      const p = project(place.coords);
      const shown =
        inRegion(place, state.region) &&
        p.z > 0.04 &&
        p.x >= 0 &&
        p.x <= width &&
        p.y >= 0 &&
        p.y <= height;
      el.style.display = shown ? "" : "none";
      if (!shown) continue;
      el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      el.style.zIndex = place.id === state.selected ? "5" : place.id === "nairobi" ? "4" : "3";

      const label = el.querySelector<HTMLElement>(".ns-globe-label");
      if (!label) continue;
      const important = place.id === state.selected || place.id === "nairobi";
      const lw = label.offsetWidth;
      const lh = label.offsetHeight;
      const preferredLeft =
        p.x + 12 + lw > width - 4 || (place.id !== "nairobi" && p.x < cx - radius * 0.45);
      const candidates = [preferredLeft, !preferredLeft].map((leftSide) => ({
        leftSide,
        x: leftSide ? p.x - 12 - lw : p.x + 12,
        y: p.y - lh / 2,
        w: lw,
        h: lh,
      }));
      const fits = (box: Box) =>
        box.x >= 2 &&
        box.x + box.w <= width - 2 &&
        box.y >= 2 &&
        box.y + box.h <= height - 2 &&
        !occupied.some(
          (o) =>
            box.x < o.x + o.w + 3 &&
            box.x + box.w + 3 > o.x &&
            box.y < o.y + o.h + 3 &&
            box.y + box.h + 3 > o.y,
        );
      const available = candidates.find(fits);
      const chosen = available ?? candidates[0]!;
      const showLabel = important || (!!available && p.z > 0.2);
      label.style.opacity = showLabel ? "1" : "0";
      label.classList.toggle("is-left", chosen.leftSide);
      if (showLabel) occupied.push(chosen);
    }
  }

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    state.velocity = 0;
    state.target = null;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  };

  const onMove = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 4) {
      drag.moved = true;
    }
    const sensitivity = (0.35 / state.zoom) * (560 / Math.max(280, width));
    state.lon = normalizeAngle(state.lon - dx * sensitivity);
    state.lat = Math.max(-65, Math.min(65, state.lat + dy * sensitivity));
    state.velocity = Math.max(-5, Math.min(5, -dx * sensitivity));
  };

  const onUp = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const wasClick = !drag.moved && event.type === "pointerup";
    drag = null;
    canvas.classList.remove("is-dragging");
    state.holdUntil = performance.now() + 3500;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);

    if (wasClick) {
      state.velocity = 0;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (Math.hypot(x - width / 2, y - height / 2) > projection.scale()) return;
      const coords = projection.invert?.([x, y]);
      if (!coords) return;
      const country = countries.find((c) => geoContains(c, coords));
      if (!country) return;
      const candidates = PLACES.filter(
        (p) => p.country === country.properties.name && inRegion(p, state.region),
      ).sort((a, b) => geoDistance(a.coords, coords) - geoDistance(b.coords, coords));
      if (candidates[0]) onSelect(candidates[0].id);
    }
  };

  const onKey = (event: KeyboardEvent) => {
    const step = 15 / state.zoom;
    let handled = true;
    switch (event.key) {
      case "ArrowLeft":
        state.lon = normalizeAngle(state.lon - step);
        break;
      case "ArrowRight":
        state.lon = normalizeAngle(state.lon + step);
        break;
      case "ArrowUp":
        state.lat = Math.min(65, state.lat + step);
        break;
      case "ArrowDown":
        state.lat = Math.max(-65, state.lat - step);
        break;
      case "+":
      case "=":
        state.zoom = Math.min(3, state.zoom + 0.25);
        break;
      case "-":
        state.zoom = Math.max(0.8, state.zoom - 0.25);
        break;
      default:
        handled = false;
    }
    if (handled) {
      event.preventDefault();
      state.target = null;
      state.velocity = 0;
      state.holdUntil = performance.now() + 3500;
    }
  };

  const onVisibility = () => {
    if (!document.hidden && visible && !frame) {
      previous = performance.now();
      frame = requestAnimationFrame(draw);
    }
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("keydown", onKey);
  document.addEventListener("visibilitychange", onVisibility);
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    intersection.disconnect();
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointercancel", onUp);
    canvas.removeEventListener("keydown", onKey);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
