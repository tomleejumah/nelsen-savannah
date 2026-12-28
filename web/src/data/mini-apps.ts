/** Source: Android home-screen registry in android/app/src/main/java/com/app/nisisiafrica/MiniApps.java. */
const ANDROID_ASSET_ROOT =
  "https://raw.githubusercontent.com/tomleejumah/nelsen-savannah/main/android/app/src/main/res/drawable-nodpi";

export const MINI_APPS = [
  { id: "buffalo", name: "Buffalo", image: `${ANDROID_ASSET_ROOT}/mini_buffalo.png` },
  { id: "fsate", name: "FSATE", image: `${ANDROID_ASSET_ROOT}/mini_fsate.png` },
  { id: "pomora", name: "Pomora", image: `${ANDROID_ASSET_ROOT}/mini_pomora.png` },
  { id: "threads", name: "Nelsen Threads", image: `${ANDROID_ASSET_ROOT}/mini_threads.png` },
  { id: "morans", name: "Morans-dx", image: `${ANDROID_ASSET_ROOT}/mini_morans.png` },
  { id: "foundation", name: "Foundation", image: `${ANDROID_ASSET_ROOT}/mini_foundation.png` },
  { id: "morabeza", name: "Morabeza", image: `${ANDROID_ASSET_ROOT}/mini_morabeza.png` },
] as const;
