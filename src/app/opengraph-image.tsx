import { ImageResponse } from "next/og";

export const alt = "Triad — Three pieces · Infinite hops in a 3D garden tabletop game";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #FAF8F3 0%, #EFE8D8 52%, #E5EDD9 100%)",
          color: "#3F2B22",
          padding: "56px",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "112px",
            height: "112px",
            borderRadius: "28px",
            background: "#FAF8F3",
            border: "4px solid #5E3B28",
            boxShadow: "0 14px 0 #5E3B28",
            marginBottom: "28px",
            gap: "12px",
          }}
        >
          <span
            style={{
              fontSize: "50px",
              fontWeight: 800,
              color: "#2874F0",
              lineHeight: 1,
            }}
          >
            +
          </span>
          <span
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "999px",
              border: "7px solid #F05D74",
              display: "flex",
            }}
          />
        </div>

        <div
          style={{
            fontSize: "96px",
            fontWeight: 800,
            letterSpacing: "0.06em",
            color: "#3F2B22",
            lineHeight: 1,
            marginBottom: "18px",
          }}
        >
          TRIAD
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            padding: "12px 28px",
            borderRadius: "999px",
            background: "rgba(255, 253, 247, 0.92)",
            border: "2px solid rgba(94, 59, 40, 0.18)",
            fontSize: "28px",
            fontWeight: 600,
            color: "#5E3B28",
          }}
        >
          <span>Three pieces</span>
          <span>·</span>
          <span>Infinite hops</span>
          <span>·</span>
          <span style={{ color: "#2874F0" }}>Free 3D Garden Tabletop</span>
        </div>
      </div>
    ),
    size
  );
}
