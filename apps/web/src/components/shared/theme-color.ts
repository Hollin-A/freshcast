// The browser and PWA chrome colour (viewport themeColor and the web app
// manifest). Neither can read CSS variables, so this mirrors the light
// --surface-page in packages/brand/brand.css; change both together. The dark
// value is set by the Appearance script (#99).
export const THEME_COLOR = "#FAFAFA";

// The installed App's launch screen (Figma's Loading screen), the same in
// both Appearances: the manifest background_color on Android and the
// generated public/launch/ images on iOS. Mirrors --surface-inverse
// (primary-800) in packages/brand/brand.css.
export const LAUNCH_BACKGROUND = "#20341A";
