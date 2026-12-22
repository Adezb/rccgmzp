export type ChurchAnthemSlideKind = "verse" | "chant_response" | "finale";

export interface ChurchAnthemSegment {
  role: "lyric" | "chant" | "response";
  label?: "CHANT" | "RESPONSE";
  lines: ReadonlyArray<string>;
}

export interface ChurchAnthemSlide {
  index: number;
  slideNumber: number;
  kind: ChurchAnthemSlideKind;
  badge: string;
  title: string;
  segments: ReadonlyArray<ChurchAnthemSegment>;
}

export const CHURCH_ANTHEM_SLIDES: ReadonlyArray<ChurchAnthemSlide> = [
  {
    index: 0,
    slideNumber: 1,
    kind: "verse",
    badge: "VERSE 1",
    title: "Verse 1",
    segments: [
      {
        role: "lyric",
        lines: [
          "WE ARE REDEEMITES",
          "UNITED IN LOVE",
          "JESUS IS FOR US",
          "WE SHALL CONQUER",
        ],
      },
    ],
  },
  {
    index: 1,
    slideNumber: 2,
    kind: "verse",
    badge: "VERSE 2",
    title: "Verse 2",
    segments: [
      {
        role: "lyric",
        lines: [
          "WE ARE TOGETHER",
          "UNITED IN LOVE",
          "JESUS IS FOR US",
          "WE SHALL CONQUER",
        ],
      },
    ],
  },
  {
    index: 2,
    slideNumber: 3,
    kind: "verse",
    badge: "VERSE 3",
    title: "Verse 3",
    segments: [
      {
        role: "lyric",
        lines: [
          "WE ARE VICTORIOUS",
          "UNITED IN LOVE",
          "JESUS IS FOR US",
          "WE SHALL CONQUER",
        ],
      },
    ],
  },
  {
    index: 3,
    slideNumber: 4,
    kind: "verse",
    badge: "VERSE 4",
    title: "Verse 4",
    segments: [
      {
        role: "lyric",
        lines: [
          "COVENANT CHILDREN",
          "UNITED IN LOVE",
          "JESUS IS FOR US",
          "WE SHALL CONQUER",
        ],
      },
    ],
  },
  {
    index: 4,
    slideNumber: 5,
    kind: "verse",
    badge: "VERSE 5",
    title: "Verse 5",
    segments: [
      {
        role: "lyric",
        lines: ["HALLELUJAH", "HALLELUJAH", "HALLELUJAH", "HALLELUJAH"],
      },
    ],
  },
  {
    index: 5,
    slideNumber: 6,
    kind: "chant_response",
    badge: "CHANT 1",
    title: "Chant & Response 1",
    segments: [
      {
        role: "chant",
        label: "CHANT",
        lines: ["DO YOU LOVE THIS FAMILY?"],
      },
      {
        role: "response",
        label: "RESPONSE",
        lines: ["I LOVE THIS FAMILY OF GOD"],
      },
    ],
  },
  {
    index: 6,
    slideNumber: 7,
    kind: "chant_response",
    badge: "CHANT 2",
    title: "Chant & Response 2",
    segments: [
      {
        role: "chant",
        label: "CHANT",
        lines: ["TELL ME HOW CLOSELY"],
      },
      {
        role: "response",
        label: "RESPONSE",
        lines: [
          "SO CLOSELY KNITTED INTO ONE",
          "THEY’VE TAKEN ME INTO THEIR ARMS",
          "AND I’M SO GLAD TO BE A PART OF THIS GREAT FAMILY",
        ],
      },
    ],
  },
  {
    index: 7,
    slideNumber: 8,
    kind: "chant_response",
    badge: "CHANT 3",
    title: "Chant & Response 3",
    segments: [
      {
        role: "chant",
        label: "CHANT",
        lines: ["HAND IN HAND TOGETHER WE WILL WALK"],
      },
      {
        role: "response",
        label: "RESPONSE",
        lines: [
          "HAND IN HAND TOGETHER WE WILL WALK",
          "DON’T YOU KNOW YOU MEAN SO MUCH TO ME (X2)",
          "I NEED YOU TO BUILD THIS FAMILY (X2)",
          "HIGHER AND HIGHER WE WILL GO (X2)",
        ],
      },
    ],
  },
  {
    index: 8,
    slideNumber: 9,
    kind: "finale",
    badge: "FINALE",
    title: "Finale",
    segments: [
      {
        role: "lyric",
        lines: [
          "WE ARE HEIRS OF THE FATHER,",
          "WE ARE JOINT HEIRS WITH THE SON",
          "WE ARE CHILDREN OF THE KINGDOM",
          "WE ARE FAMILY, WE ARE ONE",
        ],
      },
    ],
  },
];

export const CHURCH_ANTHEM_SLIDE_COUNT = CHURCH_ANTHEM_SLIDES.length;

/**
 * Clamps any numeric index safely into the 9-slide Church Anthem range (0..8).
 */
export function clampChurchAnthemIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(CHURCH_ANTHEM_SLIDE_COUNT - 1, Math.max(0, Math.trunc(index)));
}

/**
 * Returns the permanent Church Anthem slide at the given clamped index.
 */
export function getChurchAnthemSlide(index: number): ChurchAnthemSlide {
  return CHURCH_ANTHEM_SLIDES[clampChurchAnthemIndex(index)]!;
}

/**
 * Steps forward one slide within the 9-slide Church Anthem deck without wrapping past Finale.
 */
export function getNextChurchAnthemIndex(currentIndex: number): number {
  const safe = clampChurchAnthemIndex(currentIndex);
  return clampChurchAnthemIndex(safe + 1);
}

/**
 * Steps backward one slide within the 9-slide Church Anthem deck without wrapping past Verse 1.
 */
export function getPrevChurchAnthemIndex(currentIndex: number): number {
  const safe = clampChurchAnthemIndex(currentIndex);
  return clampChurchAnthemIndex(safe - 1);
}

/**
 * Flattens segments into display-equivalent lines (including CHANT:/RESPONSE: labels)
 * so font-size estimation accounts for both line count and widest line width.
 */
export function flattenChurchAnthemLines(slide: ChurchAnthemSlide): string[] {
  const flattened: string[] = [];
  for (const segment of slide.segments) {
    segment.lines.forEach((line, idx) => {
      if (idx === 0 && segment.label) {
        flattened.push(`${segment.label}: ${line}`);
      } else {
        flattened.push(line);
      }
    });
  }
  return flattened;
}
