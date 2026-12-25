# Universal Retail POS — Commercial Videos

English commercial videos made with Remotion. Minimal white/green Apple-style
animated motion, English voiceover and captions, original UI mockups,
no third-party logos, no background music.

## 1. Feature Ad (v2, main ad)
- `Universal Retail POS - Feature Ad.mp4` — final rendered ad,
  1920×1080, 30fps, 145.7 seconds (2:26)
- Shows all main features working, scene by scene: Admin sign up +
  Recovery Key, employee permissions / Billing Panel separation, inventory
  entry + auto barcode, keyboard billing Enter flow with green Received,
  wholesale/paikari partial payment + due, accounting + Excel export,
  records/invoice search, daily alerts, power-cut draft recovery,
  phone use + future cloud in Settings, privacy/open-source closing
- `feature-ad-voiceover.mp3` — English voiceover
- `feature-ad-script.txt` — voiceover script
- `feature-ad-subtitles.srt` — English subtitles
- `src/FeatureAd.tsx` — Remotion composition
- Also copied into `~/workspace/Universal-Retail-POS-Windows/` for the
  customer app package

Re-render:
```bash
npm install
npx remotion render UniversalRetailPOSFeatureAd "Universal Retail POS - Feature Ad.mp4"
```

## 2. How to Use Software (v1)
- `How to Use Software.mp4` — 1920×1080, 30fps, about 83 seconds
- `voiceover.mp3`, `voiceover-script.txt`, `subtitles.srt`
- `src/Video.tsx` — Remotion composition

Re-render:
```bash
npx remotion render UniversalRetailPOSCommercial "How to Use Software.mp4"
```

## Preview in Remotion Studio
```bash
npm run dev
```

Notes: Remotion is free for individuals and teams of up to 3 under the
Remotion License; check remotion.dev/license for company use.
