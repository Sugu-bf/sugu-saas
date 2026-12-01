import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "70px 80px", backgroundColor: "#07111f", color: "white", fontFamily: "sans-serif" }}>
      <span style={{ fontSize: 30, color: "#ff934d" }}>pro.feredia.com</span>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 86, fontWeight: 700 }}>Feredia Partenaires</span>
        <span style={{ fontSize: 40, marginTop: 20 }}>L’espace des vendeurs, agences et coursiers</span>
      </div>
      <span style={{ fontSize: 26, color: "#ff934d" }}>Édité par SCYENS SARL</span>
    </div>,
    { width: 1200, height: 630 },
  );
}
