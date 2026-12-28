/** Source: Android home-screen registry in android/app/src/main/java/com/app/nisisiafrica/MiniApps.java. */
const ANDROID_ASSET_ROOT =
  "https://raw.githubusercontent.com/tomleejumah/nelsen-savannah/main/android/app/src/main/res/drawable-nodpi";

export const OTHER_PROGRAMMES = [
  { id: "buffalo", name: "Buffalo", image: `${ANDROID_ASSET_ROOT}/mini_buffalo.png`, url: "https://buffalo.nelsen-savannah.co.ke/" },
  { id: "fsate", name: "FSATE", image: `${ANDROID_ASSET_ROOT}/mini_fsate.png`, url: undefined },
  { id: "pomora", name: "Pomora", image: `${ANDROID_ASSET_ROOT}/mini_pomora.png`, url: undefined },
  { id: "threads", name: "Nelsen Threads", image: `${ANDROID_ASSET_ROOT}/mini_threads.png`, url: undefined },
  { id: "morans", name: "Morans-dx", image: `${ANDROID_ASSET_ROOT}/mini_morans.png`, url: "https://morans-dx.nelsen-savannah.co.ke/" },
  { id: "foundation", name: "Foundation", image: `${ANDROID_ASSET_ROOT}/mini_foundation.png`, url: undefined },
  { id: "morabeza", name: "Morabeza", image: `${ANDROID_ASSET_ROOT}/mini_morabeza.png`, url: undefined },
] as const;
