// Shared by the root layout (server) and prefs.ts (client).
export const THEME_KEY = "revalue.theme";

// Runs before the page paints (inline in <head>), so a saved theme never flashes the other one.
export const THEME_BOOT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;
