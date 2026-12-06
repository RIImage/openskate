import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";
export const ogAlt = "How Open Skate works. Run your pickup skate without the group-text chaos.";

export function howItWorksImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#071525",
          color: "#ffffff",
          padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 27,
              border: "3px solid #7fd3e6",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: "#d7263d" }} />
          </div>
          <div style={{ marginLeft: 18, fontSize: 34, letterSpacing: 6, fontWeight: 700 }}>OPEN SKATE</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 26, letterSpacing: 4, color: "#7fd3e6", fontWeight: 700 }}>HOW IT WORKS</div>
          <div style={{ marginTop: 18, fontSize: 62, fontWeight: 700, lineHeight: 1.05, width: 980 }}>
            Run your pickup skate without the group-text chaos.
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ width: "100%", height: 2, backgroundColor: "rgba(127, 211, 230, 0.45)", marginBottom: 22 }} />
          <div style={{ display: "flex", fontSize: 28, color: "rgba(255,255,255,0.82)" }}>
            Fill empty spots with local skaters · Rhode Island, Connecticut, and Massachusetts
          </div>
        </div>
      </div>
    ),
    { ...ogSize },
  );
}
