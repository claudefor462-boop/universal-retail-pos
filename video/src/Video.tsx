import React from "react";
import { AbsoluteFill, Composition, Easing, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";

const GREEN = "#0a9d58";
const DARK = "#101613";
const MUTED = "#66706a";
const BG = "#f6f8f6";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Helvetica, Arial, sans-serif";

const scenes = [
  { start: 0, dur: 8.44, kicker: "UNIVERSAL RETAIL POS", title: "Retail. Wholesale.\nOne calm system.", sub: "Billing, stock, and accounting — all in one place.", caption: "One calm, beautiful system for retail and wholesale." },
  { start: 8.44, dur: 10.97, kicker: "STEP 1 · SET UP", title: "Your PC.\nYour server.", sub: "Sign up as Admin, save your Recovery Key, create your team.", caption: "Install on your own PC. Sign up as Admin." },
  { start: 19.42, dur: 8.44, kicker: "STEP 2 · ADD PRODUCTS", title: "Any product.\nAny category.", sub: "Custom brands and units. No barcode? One is generated automatically.", caption: "Add any product. Barcode is generated automatically." },
  { start: 27.86, dur: 8.44, kicker: "STEP 3 · BILL FAST", title: "Keyboard-fast\nbilling.", sub: "Search, arrow keys, Enter. Cash is ready by default.", caption: "Search, arrow keys, Enter. Amount, received, change, done." },
  { start: 36.3, dur: 9.29, kicker: "WHOLESALE · PAIKARI", title: "Dealer prices.\nDue, under control.", sub: "Credit limits, partial payment, challan, full invoice history.", caption: "Dealer prices, due ledgers, and invoice history." },
  { start: 45.59, dur: 9.71, kicker: "RECEIPT + ACCOUNTING", title: "Clear receipt.\nClear hisab.", sub: "Total, paid, change back. Sales, profit, expenses, loans, cash.", caption: "Clear receipts. Clear accounting, every day and month." },
  { start: 55.3, dur: 9.71, kicker: "SMART ALERTS", title: "Know before\nit runs out.", sub: "Low stock, expiry, fast and slow products — calculated locally.", caption: "Low-stock and expiry alerts, calculated locally." },
  { start: 65.0, dur: 8.02, kicker: "PRIVATE BY DESIGN", title: "Your data stays\nyours.", sub: "Offline first. No AI. No tracking. Open source. Low-end PC friendly.", caption: "Offline first. Private, open source, low-end friendly." },
  { start: 73.02, dur: 9.6, kicker: "UNIVERSAL RETAIL POS", title: "Simple to bill.\nClear to account.", sub: "Private by design. Your shop, your data, your control.", caption: "Your shop, your data, your control." },
];

const Logo: React.FC<{ size?: number }> = ({ size = 72 }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.28, background: `linear-gradient(145deg,#12b76a,${GREEN})`, color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT, fontWeight: 800, fontSize: size * 0.58, boxShadow: "0 18px 40px rgba(10,157,88,.28)" }}>U</div>
);

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: "white", borderRadius: 36, boxShadow: "0 30px 80px rgba(16,24,20,.12)", border: "1px solid rgba(16,24,20,.06)", padding: 44, fontFamily: FONT, color: DARK, ...style }}>{children}</div>
);

const Row: React.FC<{ l: string; r: string; strong?: boolean; green?: boolean }> = ({ l, r, strong, green }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "15px 0", borderBottom: "1px solid #edf0ed", fontSize: 31, fontWeight: strong ? 750 : 520, color: green ? "white" : DARK, background: green ? GREEN : "transparent", borderRadius: green ? 16 : 0, paddingLeft: green ? 18 : 0, paddingRight: green ? 18 : 0 }}>
    <span>{l}</span><span>{r}</span>
  </div>
);

const Field: React.FC<{ label: string; value: string; active?: boolean }> = ({ label, value, active }) => (
  <div style={{ marginBottom: 22 }}>
    <div style={{ fontSize: 24, color: MUTED, marginBottom: 8, fontWeight: 650 }}>{label}</div>
    <div style={{ fontSize: 32, padding: "18px 22px", borderRadius: 18, background: active ? "#e9f8f0" : "#f6f8f6", border: active ? `2px solid ${GREEN}` : "2px solid #e6ebe6", fontWeight: 620 }}>{value}</div>
  </div>
);

const Mockup: React.FC<{ index: number }> = ({ index }) => {
  if (index === 0) return (
    <Card>
      <div style={{ display: "flex", gap: 18, alignItems: "center", marginBottom: 28 }}>
        <Logo size={58} />
        <div><div style={{ fontSize: 34, fontWeight: 780 }}>Good morning</div><div style={{ fontSize: 25, color: MUTED }}>Friday, 25 Dec 2026</div></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {[["Sales today", "৳48,250"], ["Net profit", "৳9,640"], ["Cash in hand", "৳31,480"], ["Due to collect", "৳12,750"]].map(([l, v]) => (
          <div key={l} style={{ background: "#f6f8f6", borderRadius: 24, padding: 26 }}>
            <div style={{ fontSize: 24, color: MUTED }}>{l}</div>
            <div style={{ fontSize: 42, fontWeight: 800, marginTop: 8 }}>{v}</div>
          </div>
        ))}
      </div>
    </Card>
  );
  if (index === 1) return (
    <Card>
      <div style={{ fontSize: 38, fontWeight: 800, marginBottom: 26 }}>Create Admin account</div>
      <Field label="Shop name" value="Universal Retail Store" />
      <Field label="Admin username" value="admin" active />
      <Field label="Password" value="••••••••••" />
      <div style={{ background: "#e9f8f0", borderRadius: 20, padding: 24, fontSize: 28, lineHeight: 1.35 }}>
        <b>Recovery Key</b><br /><span style={{ letterSpacing: 2 }}>URP-7K2P-9QX4-M8LD</span><br />
        <span style={{ color: MUTED, fontSize: 24 }}>Save it offline, in two safe places.</span>
      </div>
    </Card>
  );
  if (index === 2) return (
    <Card>
      <div style={{ fontSize: 38, fontWeight: 800, marginBottom: 24 }}>Inventory Entry</div>
      <Field label="Product name" value="Miniket Rice 5kg" active />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
        <Field label="Category" value="Grocery  +" /><Field label="Unit" value="Packet  +" />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div><div style={{ fontSize: 24, color: MUTED }}>Barcode auto-generated</div><div style={{ fontSize: 30, fontWeight: 720, letterSpacing: 2 }}>8941000010000</div></div>
        <div style={{ display: "flex", gap: 4, height: 74 }}>{[4,2,6,2,3,7,2,4,2,6,3,2,5].map((w, i) => <div key={i} style={{ width: w, background: DARK, borderRadius: 2 }} />)}</div>
      </div>
    </Card>
  );
  if (index === 3) return (
    <Card style={{ padding: 36 }}>
      <div style={{ display: "flex", gap: 14, marginBottom: 22 }}>
        <div style={{ flex: 1, background: "#e9f8f0", border: `2px solid ${GREEN}`, borderRadius: 18, padding: "17px 20px", fontSize: 30, fontWeight: 650 }}>Fresh Sugar 1kg</div>
        <div style={{ background: DARK, color: "white", borderRadius: 18, padding: "17px 22px", fontSize: 28, fontWeight: 700 }}>Enter ↵</div>
      </div>
      <Row l="Fresh Sugar 1kg  × 2" r="৳250" /><Row l="Miniket Rice 5kg  × 1" r="৳485" />
      <Row l="Grand Total" r="৳735" strong /><Row l="Payment Method" r="Cash" />
      <Row l="Received" r="৳1,000" green /><Row l="Change Back" r="৳265" strong />
    </Card>
  );
  if (index === 4) return (
    <Card>
      <div style={{ fontSize: 38, fontWeight: 800, marginBottom: 8 }}>Karim Traders</div>
      <div style={{ fontSize: 26, color: MUTED, marginBottom: 20 }}>Wholesale dealer · Credit limit ৳50,000</div>
      <Row l="Invoice MAIN-WHO-1042" r="৳4,610" /><Row l="Paid today" r="৳2,000" />
      <Row l="Due remaining" r="৳2,610" strong /><Row l="Delivery challan" r="CH-208" />
      <div style={{ marginTop: 24, background: GREEN, color: "white", textAlign: "center", borderRadius: 18, padding: 20, fontSize: 30, fontWeight: 750 }}>Record partial payment</div>
    </Card>
  );
  if (index === 5) return (
    <div style={{ display: "grid", gridTemplateColumns: "0.9fr 1.1fr", gap: 26 }}>
      <Card style={{ padding: 34 }}>
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "center" }}><Logo size={54} /></div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 12 }}>Universal Retail Store</div>
          <div style={{ fontSize: 22, color: MUTED }}>Invoice MAIN-GRO-1001</div>
        </div>
        <Row l="Grand Total" r="৳735" strong /><Row l="Paid" r="৳1,000" /><Row l="Change Back" r="৳265" strong />
      </Card>
      <Card style={{ padding: 34 }}>
        <div style={{ fontSize: 32, fontWeight: 800, marginBottom: 20 }}>This month</div>
        {([["Sales", 92], ["Gross profit", 58], ["Expenses", 34], ["Net profit", 46]] as const).map(([l, v]) => (
          <div key={l} style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 25, marginBottom: 8 }}><span>{l}</span><b>{v}%</b></div>
            <div style={{ height: 16, background: "#edf0ed", borderRadius: 99 }}><div style={{ width: `${v}%`, height: "100%", background: GREEN, borderRadius: 99 }} /></div>
          </div>
        ))}
      </Card>
    </div>
  );
  if (index === 6) return (
    <Card>
      <div style={{ fontSize: 38, fontWeight: 800, marginBottom: 22 }}>Today&apos;s Alerts</div>
      {[["Low stock", "Fresh Sugar — finishes in 2 days", "#e5484d"], ["Expiry soon", "Milk Powder — 18 days left", "#f5a524"], ["Fast product", "Miniket Rice — reorder 40 packets", GREEN], ["Slow product", "Old stock — consider a discount", MUTED]].map(([t, d, c]) => (
        <div key={t} style={{ display: "flex", gap: 18, padding: "19px 0", borderBottom: "1px solid #edf0ed", alignItems: "center" }}>
          <div style={{ width: 18, height: 18, borderRadius: 99, background: c, flexShrink: 0 }} />
          <div><div style={{ fontSize: 30, fontWeight: 750 }}>{t}</div><div style={{ fontSize: 26, color: MUTED }}>{d}</div></div>
        </div>
      ))}
    </Card>
  );
  if (index === 7) return (
    <Card>
      <div style={{ fontSize: 92, textAlign: "center", marginBottom: 10 }}>🛡️</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, justifyContent: "center" }}>
        {["Offline first", "No AI", "No tracking", "Cloud OFF", "Open source", "Low-end PC"].map((b) => (
          <div key={b} style={{ background: "#e9f8f0", color: "#067647", borderRadius: 99, padding: "14px 24px", fontSize: 28, fontWeight: 720 }}>{b}</div>
        ))}
      </div>
      <div style={{ textAlign: "center", fontSize: 27, color: MUTED, marginTop: 30, lineHeight: 1.45 }}>Data stays on your computer.<br />Backup and Excel export stay in your hands.</div>
    </Card>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
      <Logo size={150} />
      <div style={{ fontFamily: FONT, fontSize: 44, fontWeight: 820, textAlign: "center", lineHeight: 1.2 }}>Universal Retail POS</div>
      <div style={{ display: "flex", gap: 14 }}>
        {["Retail", "Wholesale", "Accounting"].map((b) => (
          <div key={b} style={{ background: "white", borderRadius: 99, padding: "13px 24px", fontFamily: FONT, fontSize: 27, fontWeight: 700, boxShadow: "0 14px 34px rgba(16,24,20,.08)" }}>{b}</div>
        ))}
      </div>
    </div>
  );
};

const Scene: React.FC<{ index: number }> = ({ index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = scenes[index];
  const opacity = interpolate(frame, [0, 0.45 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const y = interpolate(frame, [0, 0.7 * fps], [46, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const cardScale = interpolate(frame, [0.1 * fps, 0.9 * fps], [0.965, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.spring({ damping: 200 }), output: "perceptual-scale" });
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT, color: DARK }}>
      <div style={{ position: "absolute", width: 900, height: 900, borderRadius: 999, background: "radial-gradient(circle, rgba(18,183,106,.16), rgba(18,183,106,0) 68%)", right: -260, top: -320 }} />
      <div style={{ position: "absolute", inset: 0, padding: "92px 120px 150px", display: "grid", gridTemplateColumns: "0.92fr 1.08fr", gap: 80, alignItems: "center", opacity, translate: `0px ${y}px` }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 42 }}>
            <Logo size={54} />
            <div style={{ fontSize: 27, fontWeight: 780, letterSpacing: 3, color: GREEN }}>{s.kicker}</div>
          </div>
          <div style={{ fontSize: 96, lineHeight: 1.04, fontWeight: 840, letterSpacing: -2.5, whiteSpace: "pre-line" }}>{s.title}</div>
          <div style={{ fontSize: 40, lineHeight: 1.42, color: MUTED, marginTop: 34, maxWidth: 680 }}>{s.sub}</div>
        </div>
        <div style={{ scale: cardScale }}><Mockup index={index} /></div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 54, display: "flex", justifyContent: "center", opacity }}>
        <div style={{ background: "rgba(16,22,19,.92)", color: "white", fontSize: 34, fontWeight: 620, padding: "16px 34px", borderRadius: 99, maxWidth: 1500, textAlign: "center" }}>{s.caption}</div>
      </div>
    </AbsoluteFill>
  );
};

const Progress: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, background: "rgba(16,22,19,.07)", zIndex: 10 }}>
      <div style={{ height: "100%", width: `${(frame / durationInFrames) * 100}%`, background: GREEN }} />
    </div>
  );
};

export const CommercialVideo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Sequence from={Math.round(0.5 * fps)}><Audio src={staticFile("voiceover.mp3")} /></Sequence>
      {scenes.map((s, i) => (
        <Sequence key={i} from={Math.round((0.5 + s.start) * fps)} durationInFrames={Math.round(s.dur * fps)} name={`Scene ${i + 1}`}>
          <Scene index={i} />
        </Sequence>
      ))}
      <Progress />
    </AbsoluteFill>
  );
};

export const MyComposition: React.FC = () => (
  <Composition id="UniversalRetailPOSCommercial" component={CommercialVideo} durationInFrames={2478} fps={30} width={1920} height={1080} />
);
