import { Noto_Sans } from "next/font/google";

// The Brand's one family (ADR-024). Shared by the root layout and Storybook's
// preview, so stories render in the App's typeface. It's a variable font, so
// every weight the type scale uses comes from one file.
const notoSans = Noto_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const fontVariables = notoSans.variable;
