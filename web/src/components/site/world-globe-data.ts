export type Coords = [number, number];
export type Region = "kenya" | "africa" | "world";
export type RegionFilter = "all" | Region;
export type ConnectionMode = "learn" | "mentor" | "build";

export type Place = {
  id: string;
  city: string;
  country: string;
  coords: Coords;
  region: Region;
  description: string;
};

// Adapted from the interactive Kenya map in hotel-bookings.
// Locations beyond Nairobi represent the learning community's vision.
export const PLACES: Place[] = [
  {
    id: "nairobi",
    city: "Nairobi",
    country: "Kenya",
    coords: [36.8219, -1.2921],
    region: "kenya",
    description:
      "Home of the Nelsen Savannah Innovation Hub, where learners, mentors, and schools come together to turn ideas into practical projects.",
  },
  {
    id: "mombasa",
    city: "Mombasa",
    country: "Kenya",
    coords: [39.6682, -4.0435],
    region: "kenya",
    description:
      "Connect coastal learners with online courses, mentors, and projects that address the needs of their communities.",
  },
  {
    id: "kisumu",
    city: "Kisumu",
    country: "Kenya",
    coords: [34.7617, -0.0917],
    region: "kenya",
    description:
      "Bring campuses and community centres around Lake Victoria into a shared network of learning and collaboration.",
  },
  {
    id: "kampala",
    city: "Kampala",
    country: "Uganda",
    coords: [32.5825, 0.3476],
    region: "africa",
    description:
      "Imagine students across East Africa building together, sharing feedback, and learning from one another.",
  },
  {
    id: "kigali",
    city: "Kigali",
    country: "Rwanda",
    coords: [30.0619, -1.9441],
    region: "africa",
    description:
      "A place to exchange ideas about technology, entrepreneurship, and the future of African innovation.",
  },
  {
    id: "addis",
    city: "Addis Ababa",
    country: "Ethiopia",
    coords: [38.7578, 8.9806],
    region: "africa",
    description:
      "Extend practical digital skills to more young people through schools, universities, and community learning.",
  },
  {
    id: "lagos",
    city: "Lagos",
    country: "Nigeria",
    coords: [3.3792, 6.5244],
    region: "africa",
    description:
      "Connect aspiring developers and designers with peers and mentors across West and East Africa.",
  },
  {
    id: "accra",
    city: "Accra",
    country: "Ghana",
    coords: [-0.187, 5.6037],
    region: "africa",
    description:
      "Share projects, creative work, and lessons learned between learning communities across the continent.",
  },
  {
    id: "dakar",
    city: "Dakar",
    country: "Senegal",
    coords: [-17.4677, 14.7167],
    region: "africa",
    description:
      "Open new paths for collaboration between learners, educators, and innovation communities.",
  },
  {
    id: "cairo",
    city: "Cairo",
    country: "Egypt",
    coords: [31.2357, 30.0444],
    region: "africa",
    description:
      "Link learners and educators in North Africa with a wider community of digital creators.",
  },
  {
    id: "capetown",
    city: "Cape Town",
    country: "South Africa",
    coords: [18.4241, -33.9249],
    region: "africa",
    description:
      "Bring together builders from across Southern Africa to collaborate on real-world solutions.",
  },
  {
    id: "london",
    city: "London",
    country: "United Kingdom",
    coords: [-0.1276, 51.5072],
    region: "world",
    description:
      "Invite mentors and partners around the world to support African learners and showcase their work.",
  },
  {
    id: "dubai",
    city: "Dubai",
    country: "United Arab Emirates",
    coords: [55.2708, 25.2048],
    region: "world",
    description:
      "Connect young entrepreneurs with global perspectives, opportunities, and potential collaborators.",
  },
  {
    id: "bengaluru",
    city: "Bengaluru",
    country: "India",
    coords: [77.5946, 12.9716],
    region: "world",
    description:
      "Exchange knowledge about software, data, and AI with developers and educators worldwide.",
  },
  {
    id: "newyork",
    city: "New York",
    country: "United States of America",
    coords: [-74.006, 40.7128],
    region: "world",
    description:
      "Help learners share their portfolios and connect with mentors beyond their local communities.",
  },
  {
    id: "saopaulo",
    city: "São Paulo",
    country: "Brazil",
    coords: [-46.6333, -23.5505],
    region: "world",
    description:
      "Create opportunities for young people on different continents to learn from each other's projects.",
  },
  {
    id: "tokyo",
    city: "Tokyo",
    country: "Japan",
    coords: [139.6917, 35.6895],
    region: "world",
    description:
      "Explore how ideas in robotics, design, and technology can inspire builders everywhere.",
  },
];

export const MODES = {
  learn: {
    label: "Learn",
    color: "#6d4ae0",
    fill: "#c6b8ff",
    message: "Knowledge travels further when we learn together.",
    tags: ["Online courses", "Live sessions", "Coursework"],
  },
  mentor: {
    label: "Mentor",
    color: "#e44720",
    fill: "#ff9e85",
    message: "A mentor's guidance can reach a learner anywhere.",
    tags: ["Mentorship", "Feedback", "Peer support"],
  },
  build: {
    label: "Build & share",
    color: "#16856b",
    fill: "#dcfb68",
    message: "Local ideas can become solutions shared with the world.",
    tags: ["Real projects", "Community impact", "Collaboration"],
  },
} as const;

export function inRegion(place: Place, filter: RegionFilter) {
  if (filter === "all" || place.id === "nairobi") return true;
  if (filter === "africa") return place.region === "africa" || place.region === "kenya";
  return place.region === filter;
}
