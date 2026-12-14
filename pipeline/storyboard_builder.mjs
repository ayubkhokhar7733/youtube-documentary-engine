#!/usr/bin/env node
/**
 * Deterministic Transcript-to-Storyboard Builder.
 * Converts any pasted plain-text or markdown documentary transcript (from Gemini, ChatGPT, or manual writing)
 * into a complete Remotion storyboard.json with automatic visual component selection,
 * map coordinate detection, document highlights, archival Wikimedia queries, and SFX cues.
 */

const KNOWN_LOCATIONS = [
  { names: ["chang'an", "changan", "xi'an", "xian", "china", "chinese", "beijing"], coords: [108.94, 34.34], label: "Chang'an", sub: "EASTERN HUB", country: "China" },
  { names: ["constantinople", "istanbul", "byzantine", "ottoman", "bosphorus", "turkey", "anatolia"], coords: [28.98, 41.01], label: "Constantinople", sub: "BOSPHORUS STRAIT", country: "Turkey" },
  { names: ["samarkand", "uzbekistan", "central asia", "sogdian"], coords: [66.97, 39.65], label: "Samarkand", sub: "CENTRAL ASIA", country: "Uzbekistan" },
  { names: ["venice", "rome", "roman", "italy", "italian", "mediterranean"], coords: [12.49, 41.9], label: "Rome", sub: "MEDITERRANEAN", country: "Italy" },
  { names: ["persia", "persian", "iran", "tehran", "baghdad", "mesopotamia"], coords: [51.39, 35.69], label: "Persia", sub: "IMPERIAL CROSSROADS", country: "Iran" },
  { names: ["egypt", "cairo", "alexandria", "nile", "suez"], coords: [31.23, 30.04], label: "Cairo", sub: "NILE DELTA", country: "Egypt" },
  { names: ["greece", "athens", "aegean", "sparta"], coords: [23.72, 37.98], label: "Athens", sub: "AEGEAN SEA", country: "Greece" },
  { names: ["india", "delhi", "mumbai", "indian ocean"], coords: [77.21, 28.61], label: "Delhi", sub: "SOUTH ASIA", country: "India" },
  { names: ["london", "britain", "british", "england", "uk"], coords: [-0.12, 51.5], label: "London", sub: "NORTH ATLANTIC", country: "United Kingdom" },
  { names: ["paris", "france", "french"], coords: [2.35, 48.85], label: "Paris", sub: "WESTERN EUROPE", country: "France" },
  { names: ["berlin", "germany", "german"], coords: [13.4, 52.52], label: "Berlin", sub: "CENTRAL EUROPE", country: "Germany" },
  { names: ["moscow", "russia", "russian", "soviet"], coords: [37.61, 55.75], label: "Moscow", sub: "EURASIAN STEPPE", country: "Russia" },
  { names: ["new york", "washington", "america", "united states", "usa"], coords: [-74.0, 40.71], label: "New York", sub: "NORTH AMERICA", country: "United States of America" },
  { names: ["tokyo", "japan", "japanese", "pacific"], coords: [139.69, 35.68], label: "Tokyo", sub: "PACIFIC RIM", country: "Japan" },
  { names: ["spain", "madrid", "lisbon", "portugal", "atlantic"], coords: [-3.7, 40.41], label: "Iberia", sub: "ATLANTIC GATEWAY", country: "Spain" },
];

export function slugify(text) {
  return String(text || "documentary-episode")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "documentary-episode";
}

export function splitTranscriptParagraphs(rawText) {
  const cleaned = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  const rawBlocks = cleaned
    .split(/\n\s*\n+/)
    .map((block) =>
      block
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#") && !l.startsWith("---"))
        .join(" ")
        .replace(/\[(?:SFX|VISUAL|SCENE|CUE|NOTE)[^\]]*\]/gi, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);

  // If user pasted one giant block without blank lines, split cleanly by ~2 sentences
  if (rawBlocks.length === 1 && rawBlocks[0].split(/\s+/).length > 40) {
    const sentences = rawBlocks[0].match(/[^.!?]+[.!?]+/g) || [rawBlocks[0]];
    const grouped = [];
    for (let i = 0; i < sentences.length; i += 2) {
      grouped.push(sentences.slice(i, i + 2).join(" ").trim());
    }
    return grouped.filter(Boolean);
  }

  return rawBlocks;
}

function getAnchorPhrase(paragraph) {
  const words = paragraph
    .replace(/[^a-zA-Z0-9'\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.slice(0, 3).join(" ");
}

function extractYears(text) {
  const matches = text.match(/\b(1[0-9]{3}|20[0-2][0-9]|[1-9][0-9]{1,2}\s?(?:BCE|BC|CE|AD))\b/gi) || [];
  return [...new Set(matches)];
}

function detectLocations(text) {
  const lower = text.toLowerCase();
  const found = [];
  for (const loc of KNOWN_LOCATIONS) {
    if (loc.names.some((n) => lower.includes(n))) {
      found.push(loc);
    }
  }
  return found;
}

function extractNumericFacts(text) {
  const regex = /\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(thousand|million|billion|percent|%|miles|kilometers|km|troops|ships|years|men|soldiers)?\b/gi;
  const results = [];
  let m;
  while ((m = regex.exec(text)) !== null) {
    const rawNum = parseFloat(m[1].replace(/,/g, ""));
    if (Number.isNaN(rawNum)) continue;
    // Skip plain 4-digit calendar years
    if (!m[2] && rawNum >= 1000 && rawNum <= 2100) continue;
    let val = rawNum;
    const unit = (m[2] || "").toLowerCase();
    if (unit === "thousand") val = rawNum * 1000;
    results.push({ value: Math.round(val), unit: unit === "thousand" ? "" : unit });
  }
  return results;
}

export function buildStoryboardFromTranscript({
  slug,
  title,
  transcript,
  voice = "en-US-ChristopherNeural",
  accentColor = "#f5b942",
  archivalQuery = "",
}) {
  const cleanSlug = slugify(slug || title);
  const paragraphs = splitTranscriptParagraphs(transcript);
  if (paragraphs.length === 0) {
    throw new Error("Transcript is empty. Paste at least one paragraph of narration.");
  }

  const allYears = extractYears(transcript);
  const yearLabel =
    allYears.length >= 2
      ? `${allYears[0]} - ${allYears[allYears.length - 1]}`
      : allYears[0] || "HISTORICAL ARCHIVE";

  const archivalAssetName = `${cleanSlug}-archive`;
  const defaultQuery = archivalQuery.trim() || `${title} historical painting archive`;
  const archivalImagePath = `archival/${archivalAssetName}.jpg`;

  const scenes = [];
  let usedMap = false;
  let usedDoc = false;
  let usedChart = false;
  let usedKenBurns = false;

  paragraphs.forEach((para, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === paragraphs.length - 1;
    const anchorPhrase = isFirst ? undefined : getAnchorPhrase(para);
    const locs = detectLocations(para);
    const nums = extractNumericFacts(para);
    const lower = para.toLowerCase();

    // 1. Opening paragraph -> Chapter Title Card
    if (isFirst) {
      scenes.push({
        id: "scene-01-title",
        type: "TitleCard",
        startFrame: 0,
        durationInFrames: 180,
        sfx: [
          { file: "bass_riser.wav", offsetSeconds: 0.0, volume: 0.46 },
          { file: "typewriter_click.wav", offsetSeconds: 0.35, volume: 0.38 },
        ],
        props: {
          chapterNumber: "CHAPTER I",
          eyebrow: "DOCUMENTARY INVESTIGATION",
          title,
          subtitle: para.length > 135 ? `${para.slice(0, 132)}...` : para,
          yearLabel,
          accentColor,
          backgroundImage: archivalImagePath,
        },
      });
      return;
    }

    // 2. Final paragraph or explicit chronicle/record mention -> DocumentCutout
    const mentionsDocument =
      isLast ||
      /\b(chronicle|record|diary|letter|treaty|report|archive|manuscript|document|newspaper)\b/i.test(
        lower
      );
    if (mentionsDocument && !usedDoc) {
      usedDoc = true;
      const sentences = (para.match(/[^.!?]+[.!?]+/g) || [para]).map((s) => s.trim());
      const bodyLines =
        sentences.length >= 2
          ? sentences.slice(0, 3)
          : [
              para,
              `Primary archival records confirm the lasting impact of ${title}.`,
            ];
      scenes.push({
        id: `scene-${String(idx + 1).padStart(2, "0")}-document`,
        type: "DocumentCutout",
        anchorPhrase,
        startFrame: idx * 210,
        durationInFrames: 240,
        sfx: [
          { file: "paper_rustle.wav", offsetSeconds: 0.05, volume: 0.56 },
          { file: "marker_highlight.wav", offsetSeconds: 0.9, volume: 0.55 },
        ],
        props: {
          publication: "ARCHIVAL RECORD // PRIMARY SOURCE",
          dateLabel: yearLabel,
          stampText: "VERIFIED SOURCE",
          headline: title,
          subheadline: "Key historical evidence highlighted from the narration transcript.",
          archivalImageSrc: archivalImagePath,
          bodyLines,
          highlights: [
            { lineIndex: 0, color: "yellow", triggerFrame: 28 },
            ...(bodyLines.length > 1 ? [{ lineIndex: bodyLines.length - 1, color: "red", triggerFrame: 110 }] : []),
          ],
        },
      });
      return;
    }

    // 3. Geography / location mentions -> MapScene
    if (locs.length > 0 && !usedMap) {
      usedMap = true;
      const primary = locs[0];
      const secondary = locs[1] || KNOWN_LOCATIONS.find((l) => l.label !== primary.label) || primary;
      const fromCenter = [
        Number(((primary.coords[0] + secondary.coords[0]) / 2 - 8).toFixed(2)),
        Number(((primary.coords[1] + secondary.coords[1]) / 2).toFixed(2)),
      ];
      const toCenter = [primary.coords[0], primary.coords[1]];
      const highlightedCountries = [...new Set(locs.map((l) => l.country))];

      scenes.push({
        id: `scene-${String(idx + 1).padStart(2, "0")}-map`,
        type: "MapScene",
        anchorPhrase,
        startFrame: idx * 210,
        durationInFrames: 240,
        lowerThird: {
          tag: "GEOGRAPHIC CONTEXT",
          title: locs.map((l) => l.label).slice(0, 2).join(" & "),
          subtitle: "Vector cartography synced to narration",
        },
        sfx: [
          { file: "map_whoosh.wav", offsetSeconds: 0.08, volume: 0.58 },
          { file: "typewriter_click.wav", offsetSeconds: 1.0, volume: 0.35 },
        ],
        props: {
          projection: "naturalEarth",
          fromCenter,
          toCenter,
          fromZoom: 1.7,
          toZoom: 2.65,
          highlightedCountries,
          routes:
            locs.length >= 2
              ? [
                  {
                    id: "primary-corridor",
                    color: accentColor,
                    dashed: true,
                    points: locs.slice(0, 4).map((l) => l.coords),
                  },
                ]
              : [],
          pins: locs.slice(0, 3).map((l, pIdx) => ({
            coordinates: l.coords,
            label: l.label,
            sublabel: l.sub,
            appearAtProgress: 0.1 + pIdx * 0.28,
            color: accentColor,
          })),
        },
      });
      return;
    }

    // 4. Strong numeric stats -> DataChart
    if (nums.length >= 1 && !usedChart) {
      usedChart = true;
      const topStat = nums[0];
      scenes.push({
        id: `scene-${String(idx + 1).padStart(2, "0")}-chart`,
        type: "DataChart",
        anchorPhrase,
        startFrame: idx * 210,
        durationInFrames: 210,
        sfx: [{ file: "typewriter_click.wav", offsetSeconds: 0.15, volume: 0.42 }],
        props: {
          mode: nums.length >= 2 ? "bar" : "counter",
          title,
          subtitle: para.length > 110 ? `${para.slice(0, 107)}...` : para,
          unit: topStat.unit ? ` ${topStat.unit}` : "",
          heroValue: topStat.value,
          heroLabel: para.length > 90 ? `${para.slice(0, 87)}...` : para,
          data: nums.slice(0, 4).map((n, nIdx) => ({
            label: `Metric ${nIdx + 1}`,
            value: n.value,
            color: nIdx === 0 ? accentColor : "#69b7ff",
          })),
        },
      });
      return;
    }

    // 5. Archival Ken Burns Photo (or alternate between KenBurns & TechnicalDiagram3D)
    if (!usedKenBurns || idx % 2 === 1) {
      usedKenBurns = true;
      scenes.push({
        id: `scene-${String(idx + 1).padStart(2, "0")}-archival`,
        type: "KenBurns",
        anchorPhrase,
        startFrame: idx * 210,
        durationInFrames: 210,
        lowerThird: {
          tag: "ARCHIVAL EVIDENCE",
          title,
          subtitle: "Public Domain Collection // Wikimedia Commons",
        },
        sfx: [{ file: "camera_shutter.wav", offsetSeconds: 0.05, volume: 0.5 }],
        props: {
          imageSrc: archivalImagePath,
          caption: para.length > 120 ? `${para.slice(0, 117)}...` : para,
          archiveSource: "WIKIMEDIA COMMONS PUBLIC DOMAIN",
          year: yearLabel,
          startScale: 1.04,
          endScale: 1.2,
          startX: idx % 2 === 0 ? -16 : 16,
          endX: idx % 2 === 0 ? 16 : -16,
          startY: -8,
          endY: 10,
          tiltDegrees: 2.0,
        },
      });
      return;
    }

    scenes.push({
      id: `scene-${String(idx + 1).padStart(2, "0")}-diagram`,
      type: "TechnicalDiagram3D",
      anchorPhrase,
      startFrame: idx * 210,
      durationInFrames: 210,
      sfx: [{ file: "map_whoosh.wav", offsetSeconds: 0.08, volume: 0.45 }],
      props: {
        title,
        subtitle: para.length > 110 ? `${para.slice(0, 107)}...` : para,
        modelType: "astrolabe",
        accentColor,
      },
    });
  });

  const totalFrames = scenes.length * 210;
  return {
    slug: cleanSlug,
    title,
    voice,
    fps: 30,
    width: 1920,
    height: 1080,
    showCaptions: true,
    archivalAssets: [
      {
        name: archivalAssetName,
        query: defaultQuery,
      },
    ],
    scenes,
    totalFrames,
    durationSeconds: Number((totalFrames / 30).toFixed(2)),
    words: [],
  };
}
