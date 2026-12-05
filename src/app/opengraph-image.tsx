import { siteImage, OG_SIZE, OG_TYPE } from "@/lib/og";

export const alt = "AuthGuide. Efficient way to build OAuth.";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
  return siteImage();
}
