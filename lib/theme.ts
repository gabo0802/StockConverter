export type ThemeMode = "light" | "dark";

export const THEME_KEY = "strategy-signal-theme";

/** Runs before the first paint so a dark page never flashes white. */
export const THEME_SCRIPT = `var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t`;
