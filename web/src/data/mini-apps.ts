/** Mirrors android/app/src/main/java/com/app/nisisiafrica/MiniApps.java. */
import buffalo from "@/assets/mini/mini_buffalo.png";
import fsate from "@/assets/mini/mini_fsate.png";
import foundation from "@/assets/mini/mini_foundation.png";
import morabeza from "@/assets/mini/mini_morabeza.png";
import morans from "@/assets/mini/mini_morans.png";
import pomora from "@/assets/mini/mini_pomora.png";
import kidons from "@/assets/mini/mini_kidons.png";
import nelsaver from "@/assets/mini/mini_nelsaver.png";
import threads from "@/assets/mini/mini_threads.png";

export const MINI_APPS = [
  { id: "buffalo", name: "Buffalo", image: buffalo, url: "https://buffalo.nelsen-savannah.co.ke/" },
  { id: "fsate", name: "FSATE", image: fsate, url: "" },
  { id: "pomora", name: "Pomora", image: pomora, url: "" },
  { id: "threads", name: "Nelsen Threads", image: threads, url: "" },
  { id: "morans", name: "Morans-dx", image: morans, url: "https://morans-dx.nelsen-savannah.co.ke/" },
  { id: "foundation", name: "Foundation", image: foundation, url: "" },
  { id: "morabeza", name: "Morabeza", image: morabeza, url: "" },
  { id: "kidons", name: "Kidons", image: kidons, url: "" },
  { id: "nelsaver", name: "Nelsaver", image: nelsaver, url: "" },
] as const;
