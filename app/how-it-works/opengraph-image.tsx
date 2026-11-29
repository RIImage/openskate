import { howItWorksImage, ogAlt, ogContentType, ogSize } from "./og";

export const alt = ogAlt;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return howItWorksImage();
}
