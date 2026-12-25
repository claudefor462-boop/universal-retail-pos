import React from "react";
import { AbsoluteFill, Composition, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";

const GREEN = "#0a9d58";
const DARK = "#101613";
const MUTED = "#66706a";
const BG = "#f6f8f6";
const SOFT = "#e9f8f0";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Helvetica, Arial, sans-serif";
const EASE = Easing.bezier(0.16, 1, 0.3, 1);

// voice duration + 1.4s breathing room per scene
const VOICE = [10.88, 10.72, 10.88, 9.76, 11.68, 11.72, 12.16, 9.96, 11.08, 9.84, 7.92, 12.24];
const DUR = VOICE.map((v) => v + 1.4);
const STARTS = DUR.map((_, i) => DUR.slice(0, i).reduce((a, b) => a + b, 0));
export const FEATURE_AD_SECONDS = DUR.reduce((a, b) => a + b, 0);

const scenes = [
  { kicker: "UNIVERSAL RETAIL POS", title: "Retail. Wholesale.\nOne calm system.", sub: "Billing, stock and accounting — working together, in one place.", caption: "One calm, beautiful system for retail and wholesale." },
  { kicker: "START · ADMIN", title: "Your PC.\nYour server.", sub: "Sign up as Admin. Save your Recovery Key. Everything starts from the Admin Panel.", caption: "Sign up as Admin on your own PC." },
  { kicker: "TEAM · PERMISSIONS", title: "Everyone sees\nonly their work.", sub: "Designation, branch and permissions from Admin. Billing Panel has no Admin option.", caption: "Cashiers bill and see only their own history." },
  { kicker: "INVENTORY", title: "Any product.\nAny category.", sub: "Custom category, brand and unit. Blank barcode? One is generated automatically.", caption: "Add any product. Barcode generates automatically." },
  { kicker: "BILLING · KEYBOARD FAST", title: "Type. Enter.\nDone.", sub: "Arrow keys select. Cash is ready. Received turns green. Change appears.", caption: "Search, arrow keys, Enter. Amount, received, change, done." },
  { kicker: "WHOLESALE · PAIKARI", title: "Dealer price.\nDue, under control.", sub: "Credit limit, bulk sale, partial payment, challan and full invoice history.", caption: "Partial payment taken. Remaining due stays clear." },
  { kicker: "ACCOUNTING", title: "Every taka,\nclear hisab.", sub: "Sales, profit, cash, expenses, rent, bills, loan — day and month, with Excel export.", caption: "Sales, profit, expenses and loan, always clear." },
  { kicker: "RECORDS", title: "Every record\nstays.", sub: "Search any invoice. Cancelled and return records are kept, never silently erased.", caption: "Search any invoice. History tells the truth." },
  { kicker: "DAILY ALERTS", title: "Know before\nit runs out.", sub: "Low stock, expiry, fast and slow products — calculated locally. No AI.", caption: "Alerts every morning, calculated on your computer." },
  { kicker: "POWER CUT SAFE", title: "Current gele,\ndata thakbe.", sub: "Unfinished bill and entry autosave. Restart returns exactly where you left.", caption: "Power cut? Your draft is recovered exactly." },
  { kicker: "PHONE · FUTURE CLOUD", title: "Phone eo\ncholbe.", sub: "Same Wi-Fi, phone billing. Future cloud waits in Settings, off by default.", caption: "Phone billing today. Cloud later, only if you choose." },
  { kicker: "UNIVERSAL RETAIL POS", title: "Your shop.\nYour data.\nYour control.", sub: "Private by design. No AI. No tracking. Open source. Low-end PC friendly.", caption: "Your shop. Your data. Your control." },
];

/* ---------- animation helpers ---------- */
const useP = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  return { frame, fps, t: frame / fps, p: frame / Math.max(1, durationInFrames) };
};
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
// 0->1 between startSec and startSec+len
const seg = (t: number, start: number, len = 0.6) => interpolate(t, [start, start + len], [0, 1], { ...clamp, easing: EASE });
const typed = (text: string, t: number, start: number, cps = 14) => text.slice(0, Math.max(0, Math.floor((t - start) * cps)));
const fmt = (n: number) => "৳" + Math.round(n).toLocaleString("en-IN");

const Logo: React.FC<{ size?: number }> = ({ size = 64 }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.28, background: `linear-gradient(145deg,#12b76a,${GREEN})`, color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT, fontWeight: 800, fontSize: size * 0.58, boxShadow: "0 18px 40px rgba(10,157,88,.30)", flexShrink: 0 }}>U</div>
);

const Window: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { t } = useP();
  const floatY = Math.sin(t * 1.1) * 7;
  return (
    <div style={{ background: "white", borderRadius: 38, boxShadow: "0 40px 100px rgba(16,24,20,.14)", border: "1px solid rgba(16,24,20,.06)", overflow: "hidden", fontFamily: FONT, color: DARK, translate: `0px ${floatY}px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "20px 30px", borderBottom: "1px solid #eef1ee", background: "#fbfcfb" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 15, height: 15, borderRadius: 99, background: c }} />)}
        <div style={{ marginLeft: 14, fontSize: 25, fontWeight: 720, color: MUTED }}>{title}</div>
        <div style={{ marginLeft: "auto", fontSize: 23, color: MUTED }}>Dhaka · 25 Dec 2026</div>
      </div>
      <div style={{ padding: 38 }}>{children}</div>
    </div>
  );
};

const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const { t, fps, frame } = useP();
  const s = spring({ frame: frame - at * fps, fps, config: { damping: 200 } });
  return <div style={{ opacity: seg(t, at, 0.35), translate: `0px ${(1 - s) * 34}px`, scale: 0.97 + s * 0.03, ...style }}>{children}</div>;
};

const Field: React.FC<{ label: string; value: string; active?: boolean; caret?: boolean }> = ({ label, value, active, caret }) => (
  <div style={{ marginBottom: 20 }}>
    <div style={{ fontSize: 23, color: MUTED, marginBottom: 7, fontWeight: 650 }}>{label}</div>
    <div style={{ fontSize: 31, padding: "16px 20px", borderRadius: 17, background: active ? SOFT : "#f6f8f6", border: active ? `2px solid ${GREEN}` : "2px solid #e6ebe6", fontWeight: 620, minHeight: 38 }}>
      {value}{caret ? <span style={{ color: GREEN }}>|</span> : null}
    </div>
  </div>
);

const Row: React.FC<{ l: string; r: string; strong?: boolean; green?: boolean; red?: boolean }> = ({ l, r, strong, green, red }) => (
  <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 0", borderBottom: "1px solid #edf0ed", fontSize: 30, fontWeight: strong ? 780 : 540, color: green ? "white" : red ? "#d92d20" : DARK, background: green ? GREEN : "transparent", borderRadius: green ? 16 : 0, paddingLeft: green ? 18 : 0, paddingRight: green ? 18 : 0, transition: "none" }}>
    <span>{l}</span><span>{r}</span>
  </div>
);

const Chip: React.FC<{ children: React.ReactNode; solid?: boolean }> = ({ children, solid }) => (
  <div style={{ background: solid ? GREEN : SOFT, color: solid ? "white" : "#067647", borderRadius: 99, padding: "12px 22px", fontSize: 26, fontWeight: 720, display: "inline-flex" }}>{children}</div>
);

const Key: React.FC<{ label: string; pressed?: boolean }> = ({ label, pressed }) => (
  <div style={{ background: pressed ? GREEN : DARK, color: "white", borderRadius: 15, padding: "13px 20px", fontSize: 26, fontWeight: 750, scale: pressed ? 0.93 : 1, boxShadow: pressed ? "0 4px 14px rgba(10,157,88,.4)" : "0 10px 22px rgba(16,22,19,.22)" }}>{label}</div>
);

const Bar: React.FC<{ pct: number; color?: string; h?: number }> = ({ pct, color = GREEN, h = 16 }) => (
  <div style={{ height: h, background: "#edf0ed", borderRadius: 99, overflow: "hidden" }}>
    <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: "100%", background: color, borderRadius: 99 }} />
  </div>
);

const Check: React.FC<{ label: string; at: number }> = ({ label, at }) => {
  const { t } = useP();
  const on = seg(t, at, 0.3);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, fontWeight: 640, opacity: 0.35 + on * 0.65 }}>
      <div style={{ width: 34, height: 34, borderRadius: 99, background: on > 0.5 ? GREEN : "#dfe5df", color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 21, fontWeight: 800, scale: 0.7 + on * 0.3 }}>✓</div>
      {label}
    </div>
  );
};

/* ---------- working mockups ---------- */
const Mockup: React.FC<{ index: number }> = ({ index }) => {
  const { t, fps, frame } = useP();

  if (index === 0) {
    const k = seg(t, 0.8, 2.2);
    const kpis: [string, number][] = [["Sales today", 48250], ["Net profit", 9640], ["Cash in hand", 31480], ["Due to collect", 12750]];
    return (
      <Window title="Admin Panel · Dashboard">
        <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 26 }}>
          <Logo size={56} />
          <div><div style={{ fontSize: 34, fontWeight: 800 }}>Good morning</div><div style={{ fontSize: 24, color: MUTED }}>Retail + wholesale, one hisab</div></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          {kpis.map(([l, v], i) => (
            <Rise key={l} at={0.5 + i * 0.35}>
              <div style={{ background: "#f6f8f6", borderRadius: 24, padding: 24 }}>
                <div style={{ fontSize: 24, color: MUTED }}>{l}</div>
                <div style={{ fontSize: 44, fontWeight: 840, marginTop: 6 }}>{fmt(v * k)}</div>
              </div>
            </Rise>
          ))}
        </div>
        <Rise at={2.6} style={{ marginTop: 24 }}>
          <div style={{ display: "flex", gap: 12 }}>{["Retail bill", "Paikari due", "Accounting"].map((c) => <Chip key={c}>{c}</Chip>)}</div>
        </Rise>
      </Window>
    );
  }

  if (index === 1) {
    const shop = typed("Universal Retail Store", t, 1.0, 16);
    const reveal = seg(t, 4.6, 0.8);
    return (
      <Window title="First run · Admin Sign Up">
        <div style={{ fontSize: 38, fontWeight: 820, marginBottom: 24 }}>Create Admin account</div>
        <Field label="Shop name" value={shop} active={t < 3.2} caret={t < 3.2} />
        <Field label="Admin username" value={typed("admin", t, 3.3, 10)} active={t >= 3.2 && t < 4.4} />
        <Field label="Password" value={"•".repeat(Math.min(10, Math.max(0, Math.floor((t - 3.9) * 12))))} />
        <div style={{ background: SOFT, borderRadius: 20, padding: 24, opacity: reveal, translate: `0px ${(1 - reveal) * 26}px` }}>
          <div style={{ fontSize: 27, fontWeight: 780 }}>Recovery Key — save it offline</div>
          <div style={{ fontSize: 33, letterSpacing: 3, fontWeight: 760, marginTop: 8 }}>URP-7K2P-9QX4-M8LD</div>
          <div style={{ fontSize: 24, color: MUTED, marginTop: 6 }}>Password harale, ei key diyei ferot ashba.</div>
        </div>
        <Rise at={6.4} style={{ marginTop: 22 }}><Chip solid>Admin Panel ready ✓</Chip></Rise>
      </Window>
    );
  }

  if (index === 2) {
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1.05fr 0.95fr", gap: 24 }}>
        <Window title="Admin Panel · Employees">
          <div style={{ fontSize: 33, fontWeight: 820, marginBottom: 18 }}>Add employee</div>
          <Field label="Name" value={typed("Rahim Uddin", t, 0.8, 13)} active />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Field label="Designation" value="Cashier +" />
            <Field label="Branch" value="Main Branch" />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 13, marginTop: 6 }}>
            <Check label="Can bill" at={3.4} />
            <Check label="Own history only" at={4.1} />
            <Check label="Profit / accounting hidden" at={4.8} />
          </div>
        </Window>
        <Rise at={5.6}>
          <Window title="Billing Panel">
            <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
              <Chip solid>Bill</Chip><Chip>My Billing History</Chip><Chip>Lock</Chip>
            </div>
            <Row l="MAIN-1001 · Sugar ×2" r="৳250" />
            <Row l="MAIN-1002 · Rice ×1" r="৳485" />
            <div style={{ marginTop: 22, background: "#fff4e5", color: "#b54708", borderRadius: 16, padding: "16px 20px", fontSize: 26, fontWeight: 720, textAlign: "center" }}>
              No Admin option here
            </div>
          </Window>
        </Rise>
      </div>
    );
  }

  if (index === 3) {
    const bars = [4, 2, 6, 2, 3, 7, 2, 4, 2, 6, 3, 2, 5, 3, 6, 2];
    const draw = seg(t, 4.8, 1.4);
    return (
      <Window title="Inventory Entry">
        <Field label="Product name" value={typed("Miniket Rice 5kg", t, 0.8, 15)} active caret={t < 2.4} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
          <Field label="Category" value={t > 2.8 ? "Grocery +" : ""} active={t > 2.4 && t < 3.6} />
          <Field label="Brand" value={t > 3.6 ? "Fresh +" : ""} />
          <Field label="Unit" value={t > 4.2 ? "Packet +" : ""} />
        </div>
        <Rise at={4.8}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f6f8f6", borderRadius: 22, padding: 26 }}>
            <div>
              <div style={{ fontSize: 24, color: MUTED }}>Barcode was blank — auto-generated</div>
              <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: 2, marginTop: 6 }}>8941000010000</div>
              <div style={{ marginTop: 12 }}><Chip>Print label</Chip></div>
            </div>
            <div style={{ display: "flex", gap: 4, height: 92, alignItems: "stretch" }}>
              {bars.map((w, i) => (
                <div key={i} style={{ width: w, background: DARK, borderRadius: 2, scale: `1 ${Math.min(1, Math.max(0.05, draw * bars.length - i))}`, transformOrigin: "bottom" }} />
              ))}
            </div>
          </div>
        </Rise>
      </Window>
    );
  }

  if (index === 4) {
    const query = typed("sugar", t, 0.8, 9);
    const qty = t < 3.4 ? 1 : t < 4.2 ? 2 : 3;
    const step = t < 5.6 ? 0 : t < 6.8 ? 1 : t < 8.0 ? 2 : 3; // cash, amount, received, change
    const enterPress = (t > 2.6 && t < 2.95) || (t > 5.3 && t < 5.65) || (t > 6.5 && t < 6.85) || (t > 7.7 && t < 8.05);
    return (
      <Window title="Billing Panel · New Bill">
        <div style={{ display: "flex", gap: 14, marginBottom: 18, alignItems: "center" }}>
          <div style={{ flex: 1, background: SOFT, border: `2px solid ${GREEN}`, borderRadius: 17, padding: "15px 20px", fontSize: 31, fontWeight: 660 }}>
            {query}{t < 2.6 ? <span style={{ color: GREEN }}>|</span> : null}
          </div>
          <Key label="↑ ↓" pressed={t > 1.7 && t < 2.5} />
          <Key label="Enter ↵" pressed={enterPress} />
        </div>
        {t > 1.4 && t < 3.0 && (
          <div style={{ marginBottom: 14, border: "1px solid #e6ebe6", borderRadius: 17, overflow: "hidden" }}>
            <div style={{ padding: "14px 20px", fontSize: 29, background: t > 2.0 ? GREEN : "white", color: t > 2.0 ? "white" : DARK, fontWeight: 680 }}>Fresh Sugar 1kg — ৳125</div>
            <div style={{ padding: "14px 20px", fontSize: 29 }}>Brown Sugar 500g — ৳95</div>
          </div>
        )}
        <Row l={`Fresh Sugar 1kg · Tran Qty ${qty}`} r={fmt(125 * qty)} strong={qty === 3} />
        <Row l="Adjust M.R.P (scales with qty)" r={fmt(125 * qty)} />
        <Row l="Grand Total" r={fmt(125 * qty + 360)} strong />
        <div style={{ marginTop: 8 }}>
          <Row l="Payment Method" r="Cash" green={step === 0 && t > 5.0} />
          <Row l="Amount" r={step >= 1 ? "৳1,000" : "—"} green={step === 1} />
          <Row l="Received" r={step >= 2 ? "৳1,000" : "—"} green={step >= 2} />
          <Row l="Change Back" r={step >= 3 ? "৳265" : "—"} strong={step >= 3} />
        </div>
        <Rise at={8.8} style={{ marginTop: 18 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <Chip solid>Receipt printed ✓</Chip>
            <span style={{ fontSize: 25, color: MUTED }}>Grand ৳735 · Paid ৳1,000 · Change ৳265</span>
          </div>
        </Rise>
      </Window>
    );
  }

  if (index === 5) {
    const bulk = Math.round(40 * seg(t, 1.2, 1.8));
    const paid = 2000 * seg(t, 4.6, 1.4);
    const due = 4610 - paid;
    return (
      <Window title="Wholesale · Karim Traders">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 36, fontWeight: 820 }}>Karim Traders</div>
            <div style={{ fontSize: 25, color: MUTED }}>Dealer price · Credit limit ৳50,000</div>
          </div>
          <Chip>Paikari</Chip>
        </div>
        <Row l={`Miniket Rice × ${bulk} (bulk)`} r={fmt(461 * (bulk / 10))} />
        <Row l="Invoice MAIN-WHO-1042" r="৳4,610" strong />
        <Row l="Paid today (partial)" r={fmt(paid)} green={t > 5.2} />
        <Row l="Due remaining" r={fmt(due)} strong red={t > 6.2} />
        <div style={{ marginTop: 20 }}>
          <Bar pct={(paid / 4610) * 100} h={20} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24, color: MUTED, marginTop: 9 }}>
            <span>Collected</span><span>Baki ledger updated</span>
          </div>
        </div>
        <Rise at={7.6} style={{ marginTop: 22 }}>
          <div style={{ display: "flex", gap: 12 }}><Chip solid>Delivery challan CH-208</Chip><Chip>Invoice history</Chip></div>
        </Rise>
      </Window>
    );
  }

  if (index === 6) {
    const k = seg(t, 0.8, 2.0);
    return (
      <Window title="Accounting · This Month">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 20 }}>
          {([["Sales", 185715], ["Net profit", 27400], ["Cash", 96480]] as [string, number][]).map(([l, v]) => (
            <div key={l} style={{ background: "#f6f8f6", borderRadius: 22, padding: 22 }}>
              <div style={{ fontSize: 24, color: MUTED }}>{l}</div>
              <div style={{ fontSize: 38, fontWeight: 840, marginTop: 5 }}>{fmt(v * k)}</div>
            </div>
          ))}
        </div>
        <Rise at={2.8}><Row l="Shop expense · Generator fuel" r="৳1,500" /></Rise>
        <Rise at={3.7}><Row l="Personal · Cha-nasta" r="৳420" /></Rise>
        <Rise at={4.6}><Row l="Recurring · Shop rent (1st)" r="৳25,000" /></Rise>
        <Rise at={5.5}>
          <Row l="Loan remaining" r="৳1,94,000" strong />
          <div style={{ marginTop: 12 }}><Bar pct={22} color="#f5a524" /></div>
        </Rise>
        <Rise at={7.2} style={{ marginTop: 22 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <Chip solid>Export Excel</Chip>
            <span style={{ fontSize: 25, color: MUTED, opacity: seg(t, 8.0, 0.5) }}>hisab-month.xlsx downloaded ✓</span>
          </div>
        </Rise>
      </Window>
    );
  }

  if (index === 7) {
    const q = typed("MAIN-1042", t, 0.9, 10);
    return (
      <Window title="Records · History">
        <div style={{ background: SOFT, border: `2px solid ${GREEN}`, borderRadius: 17, padding: "15px 20px", fontSize: 31, fontWeight: 660, marginBottom: 20 }}>
          🔎 {q}{t < 2.2 ? <span style={{ color: GREEN }}>|</span> : null}
        </div>
        <Rise at={2.4}><Row l="MAIN-WHO-1042 · Karim Traders" r="৳4,610" strong /></Rise>
        <Rise at={3.4}>
          <div style={{ position: "relative" }}>
            <Row l="MAIN-1038 · Cancelled bill" r="৳920" />
            <div style={{ position: "absolute", right: 190, top: 6, border: "3px solid #d92d20", color: "#d92d20", borderRadius: 10, padding: "2px 14px", fontSize: 24, fontWeight: 820, rotate: "-6deg", opacity: seg(t, 4.2, 0.4), scale: 1.5 - seg(t, 4.2, 0.4) * 0.5 }}>CANCELLED</div>
          </div>
        </Rise>
        <Rise at={5.2}><Row l="RET-311 · Return / exchange" r="৳250" /></Rise>
        <Rise at={6.2}><Row l="CH-208 · Delivery challan" r="Delivered" /></Rise>
        <Rise at={7.4} style={{ marginTop: 20 }}><Chip>Nothing silently erased ✓</Chip></Rise>
      </Window>
    );
  }

  if (index === 8) {
    const alerts: [string, string, string, number][] = [
      ["Low stock", "Fresh Sugar — finishes in 2 days", "#e5484d", 14],
      ["Expiry soon", "Milk Powder — 18 days left", "#f5a524", 38],
      ["Fast product", "Miniket Rice — reorder 40 packets", GREEN, 86],
      ["Slow product", "Old stock — consider a discount", MUTED, 52],
    ];
    return (
      <Window title="Daily Alerts · Calculated locally">
        {alerts.map(([title, desc, color, pct], i) => (
          <Rise key={title} at={0.7 + i * 1.15}>
            <div style={{ padding: "15px 0", borderBottom: "1px solid #edf0ed" }}>
              <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                <div style={{ width: 18, height: 18, borderRadius: 99, background: color, flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 31, fontWeight: 780 }}>{title}</div>
                  <div style={{ fontSize: 26, color: MUTED }}>{desc}</div>
                </div>
              </div>
              <div style={{ marginTop: 11, marginLeft: 34 }}><Bar pct={pct * seg(t, 1.0 + i * 1.15, 0.9)} color={color} h={12} /></div>
            </div>
          </Rise>
        ))}
        <Rise at={5.8} style={{ marginTop: 20 }}><Chip>No AI · No internet needed</Chip></Rise>
      </Window>
    );
  }

  if (index === 9) {
    const cut = t > 3.2 && t < 4.6;
    const back = seg(t, 4.8, 0.8);
    return (
      <div style={{ position: "relative" }}>
        <Window title="Billing Panel · Draft autosaved">
          <Row l="Fresh Sugar 1kg × 2" r="৳250" />
          <Row l="Miniket Rice 5kg × 1" r="৳485" />
          <Row l="Grand Total" r="৳735" strong />
          <div style={{ marginTop: 20, display: "flex", gap: 12 }}>
            <Chip>Autosaved ✓</Chip>
            <span style={{ fontSize: 25, color: MUTED, alignSelf: "center" }}>every entry, as you type</span>
          </div>
        </Window>
        {cut && (
          <AbsoluteFill style={{ background: "#0b0f0d", borderRadius: 38, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, fontFamily: FONT }}>
            <div style={{ fontSize: 84 }}>⚡</div>
            <div style={{ color: "white", fontSize: 42, fontWeight: 800 }}>Power cut</div>
            <div style={{ color: "#9fb3a8", fontSize: 28 }}>Current chole gelo…</div>
          </AbsoluteFill>
        )}
        <div style={{ marginTop: 24, opacity: back, translate: `0px ${(1 - back) * 30}px`, background: "white", borderRadius: 28, boxShadow: "0 30px 70px rgba(16,24,20,.12)", padding: 30, fontFamily: FONT }}>
          <div style={{ fontSize: 33, fontWeight: 820, color: GREEN }}>✓ Recovered draft</div>
          <div style={{ fontSize: 28, color: MUTED, marginTop: 8 }}>Same bill, same place. Nothing entered was lost.</div>
        </div>
      </div>
    );
  }

  if (index === 10) {
    const phoneY = (1 - spring({ frame: frame - 0.5 * fps, fps, config: { damping: 200 } })) * 90;
    return (
      <div style={{ display: "flex", gap: 34, alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 400, background: DARK, borderRadius: 54, padding: 16, boxShadow: "0 44px 90px rgba(16,24,20,.28)", translate: `0px ${phoneY + Math.sin(t * 1.2) * 6}px` }}>
          <div style={{ background: "white", borderRadius: 42, padding: 28, fontFamily: FONT, color: DARK, minHeight: 560 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <Logo size={42} />
              <div style={{ fontSize: 25, fontWeight: 800 }}>Billing</div>
              <div style={{ marginLeft: "auto", fontSize: 24, color: GREEN, fontWeight: 750 }}>Wi-Fi ✓</div>
            </div>
            <div style={{ background: SOFT, border: `2px solid ${GREEN}`, borderRadius: 15, padding: "13px 16px", fontSize: 26, fontWeight: 650, marginBottom: 16 }}>
              {typed("atta 2kg", t, 1.6, 9)}
            </div>
            <Row l="Atta 2kg × 1" r="৳145" />
            <Row l="Grand Total" r="৳145" strong />
            <div style={{ marginTop: 20, background: GREEN, color: "white", textAlign: "center", borderRadius: 16, padding: 17, fontSize: 28, fontWeight: 780 }}>Settle · Done</div>
            <div style={{ marginTop: 16, fontSize: 23, color: MUTED, textAlign: "center" }}>My Billing History only</div>
          </div>
        </div>
        <Rise at={3.4} style={{ flex: 1 }}>
          <Window title="Settings · Connection">
            <Row l="Phone use (same Wi-Fi)" r="ON" green={t > 4.2} />
            <Row l="Future cloud sync" r="OFF" strong />
            <div style={{ fontSize: 26, color: MUTED, lineHeight: 1.45, marginTop: 16 }}>
              Cloud is arranged for later. It stays off until you turn it on.
            </div>
          </Window>
        </Rise>
      </div>
    );
  }

  // closing
  const logoS = spring({ frame: frame - 0.4 * fps, fps, config: { damping: 160 } });
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, fontFamily: FONT }}>
      <div style={{ scale: logoS }}><Logo size={168} /></div>
      <div style={{ fontSize: 50, fontWeight: 850, textAlign: "center" }}>Universal Retail POS</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 13, justifyContent: "center", maxWidth: 760 }}>
        {["No AI", "No tracking", "Open source", "Low-end PC", "Retail + Paikari", "Accounting"].map((b, i) => (
          <Rise key={b} at={1.4 + i * 0.45}><Chip>{b}</Chip></Rise>
        ))}
      </div>
    </div>
  );
};

/* ---------- scene shell ---------- */
const Scene: React.FC<{ index: number }> = ({ index }) => {
  const { t, fps, frame } = useP();
  const s = scenes[index];
  const dur = DUR[index];
  const fadeIn = seg(t, 0, 0.45);
  const fadeOut = interpolate(t, [dur - 0.45, dur], [1, 0], clamp);
  const zoom = interpolate(t, [0, dur], [1.0, 1.035], { ...clamp, easing: Easing.linear });
  const titleY = (1 - spring({ frame: frame - 0.15 * fps, fps, config: { damping: 200 } })) * 44;
  const cardIn = spring({ frame: frame - 0.35 * fps, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT, color: DARK, opacity: Math.min(fadeIn, fadeOut) }}>
      <div style={{ position: "absolute", width: 980, height: 980, borderRadius: 999, background: "radial-gradient(circle, rgba(18,183,106,.17), rgba(18,183,106,0) 68%)", right: -280, top: -340 }} />
      <div style={{ position: "absolute", width: 700, height: 700, borderRadius: 999, background: "radial-gradient(circle, rgba(18,183,106,.10), rgba(18,183,106,0) 68%)", left: -260, bottom: -300 }} />
      <div style={{ position: "absolute", inset: 0, padding: "86px 110px 148px", display: "grid", gridTemplateColumns: "0.88fr 1.12fr", gap: 72, alignItems: "center", scale: zoom }}>
        <div style={{ translate: `0px ${titleY}px` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 17, marginBottom: 40 }}>
            <Logo size={52} />
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 3, color: GREEN }}>{s.kicker}</div>
          </div>
          <div style={{ fontSize: index === 11 ? 88 : 94, lineHeight: 1.04, fontWeight: 850, letterSpacing: -2.5, whiteSpace: "pre-line" }}>{s.title}</div>
          <div style={{ fontSize: 39, lineHeight: 1.42, color: MUTED, marginTop: 32, maxWidth: 660 }}>{s.sub}</div>
          <div style={{ display: "flex", gap: 9, marginTop: 46 }}>
            {scenes.map((_, i) => (
              <div key={i} style={{ width: i === index ? 44 : 13, height: 13, borderRadius: 99, background: i === index ? GREEN : "#d7ded7" }} />
            ))}
          </div>
        </div>
        <div style={{ opacity: cardIn, translate: `${(1 - cardIn) * 70}px 0px`, scale: 0.96 + cardIn * 0.04 }}>
          <Mockup index={index} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 50, display: "flex", justifyContent: "center" }}>
        <div style={{ background: "rgba(16,22,19,.93)", color: "white", fontSize: 34, fontWeight: 620, padding: "16px 36px", borderRadius: 99, maxWidth: 1540, textAlign: "center" }}>{s.caption}</div>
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

export const FeatureAdVideo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Audio src={staticFile("feature-ad-voiceover.mp3")} />
      {scenes.map((s, i) => (
        <Sequence key={i} from={Math.round(STARTS[i] * fps)} durationInFrames={Math.round(DUR[i] * fps)} name={`Scene ${i + 1} ${s.kicker}`}>
          <Scene index={i} />
        </Sequence>
      ))}
      <Progress />
    </AbsoluteFill>
  );
};

export const FeatureAdComposition: React.FC = () => (
  <Composition
    id="UniversalRetailPOSFeatureAd"
    component={FeatureAdVideo}
    durationInFrames={Math.ceil(FEATURE_AD_SECONDS * 30)}
    fps={30}
    width={1920}
    height={1080}
  />
);
