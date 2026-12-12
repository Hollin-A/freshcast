// iOS shows an installed App's launch screen only from an
// apple-touch-startup-image whose media query matches the device exactly, so
// each portrait screen size gets its own image. Android builds its launch
// screen from the manifest instead.
//
// The images in public/launch/ are generated from
// packages/brand/logo/lockup-reversed.svg on LAUNCH_BACKGROUND by
// `pnpm --filter @freshcast/web brand:assets`; add a size here and run it.

/** Portrait screen sizes in CSS pixels, with their device pixel ratio. */
const SCREENS = [
  { width: 375, height: 667, ratio: 2 }, // iPhone SE (2nd and 3rd gen), 8
  { width: 414, height: 736, ratio: 3 }, // iPhone 8 Plus
  { width: 375, height: 812, ratio: 3 }, // iPhone X, XS, 11 Pro, 12 mini, 13 mini
  { width: 414, height: 896, ratio: 2 }, // iPhone XR, 11
  { width: 414, height: 896, ratio: 3 }, // iPhone XS Max, 11 Pro Max
  { width: 390, height: 844, ratio: 3 }, // iPhone 12, 13, 14, 16e
  { width: 428, height: 926, ratio: 3 }, // iPhone 12 Pro Max, 13 Pro Max, 14 Plus
  { width: 393, height: 852, ratio: 3 }, // iPhone 14 Pro, 15, 15 Pro, 16
  { width: 430, height: 932, ratio: 3 }, // iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { width: 402, height: 874, ratio: 3 }, // iPhone 16 Pro, 17, 17 Pro
  { width: 420, height: 912, ratio: 3 }, // iPhone Air
  { width: 440, height: 956, ratio: 3 }, // iPhone 16 Pro Max, 17 Pro Max
  { width: 744, height: 1133, ratio: 2 }, // iPad mini (6th gen and later)
  { width: 768, height: 1024, ratio: 2 }, // iPad (9th gen and earlier), iPad mini 5
  { width: 810, height: 1080, ratio: 2 }, // iPad (7th to 9th gen)
  { width: 820, height: 1180, ratio: 2 }, // iPad (10th gen and later), iPad Air 4 and 5
  { width: 834, height: 1112, ratio: 2 }, // iPad Air 3, iPad Pro 10.5"
  { width: 834, height: 1194, ratio: 2 }, // iPad Pro 11" (1st to 4th gen)
  { width: 834, height: 1210, ratio: 2 }, // iPad Pro 11" (M4), iPad Air 11" (M2 and later)
  { width: 1024, height: 1366, ratio: 2 }, // iPad Pro 12.9"
  { width: 1032, height: 1376, ratio: 2 }, // iPad Pro 13" (M4), iPad Air 13" (M2 and later)
] as const;

export const LAUNCH_SCREENS = SCREENS.map(({ width, height, ratio }) => ({
  url: `/launch/launch-${width * ratio}x${height * ratio}.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));
