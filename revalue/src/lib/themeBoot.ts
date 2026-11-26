// Shared by the root layout (server) and prefs.ts (client).
export const THEME_KEY = "revalue.theme";
// "1" = motion off (Settings, or the header button): 3D calmed and page animations stopped.
export const REDUCE_3D_KEY = "revalue.reduce3d";

// Runs before the page paints (inline in <head>), so a saved theme never flashes the other one.
export const THEME_BOOT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t;if(localStorage.getItem("${REDUCE_3D_KEY}")==="1")document.documentElement.dataset.motion="off"}catch(e){}`;
