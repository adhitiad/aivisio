/**
 * Analisis kualitas thumbnail yang deterministik (tanpa model/vision).
 *
 * Dua lapisan pemeriksaan:
 *  1. Brief — apakah perintah kreatif memuat arahan focal, komposisi,
 *     kontras, penempatan teks, enhancement, dan brand safety.
 *  2. Berkas — validitas PNG, resolusi 16:9, dan ukuran berkas.
 *
 * Ini BUKAN pengganti penilaian visual manusia. Hasilnya dipakai sebagai
 * gate deterministik sebelum varian ditampilkan/ekspor.
 */

export type QualityCheckId =
  "focal" | "composition" | "contrast" | "textPlacement" | "brand" | "enhancement" | "image";

export type QualityCheck = {
  id: QualityCheckId;
  label: string;
  passed: boolean;
  score: number;
  max: number;
  detail: string;
  recommendation?: string;
};

export type ThumbnailQuality = {
  score: number;
  passed: boolean;
  checks: QualityCheck[];
  summary: string;
};

import { THUMBNAIL_QUALITY } from "./config";

const WEIGHTS: Record<QualityCheckId, number> = THUMBNAIL_QUALITY.weights;

const CHECK_LABELS: Record<QualityCheckId, string> = {
  focal: "Subjek fokus",
  composition: "Komposisi",
  contrast: "Kontras",
  textPlacement: "Penempatan teks",
  brand: "Konsistensi brand",
  enhancement: "Enhancement",
  image: "Berkas gambar",
};

export type ThumbnailBrief = {
  topic?: string | null;
  titleSuggestion?: string | null;
  visualHook?: string | null;
  rationale?: string | null;
  imagePrompt?: string | null;
  prompt?: string | null;
};

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

function checkText(
  id: Exclude<QualityCheckId, "image">,
  text: string,
  positive: RegExp[],
  negative: RegExp[],
  passedDetail: string,
  failedDetail: string,
  recommendation: string
): QualityCheck {
  const max = WEIGHTS[id];
  const hasPositive = matchesAny(text, positive);
  const hasNegative = matchesAny(text, negative);
  const passed = hasPositive && !hasNegative;
  return {
    id,
    label: CHECK_LABELS[id],
    passed,
    score: passed ? max : hasPositive ? Math.round(max / 2) : 0,
    max,
    detail: passed
      ? passedDetail
      : hasNegative
        ? `${failedDetail} (tanda bertentangan terdeteksi).`
        : failedDetail,
    recommendation: passed ? undefined : recommendation,
  };
}

function readPngSize(bytes: Buffer): { width: number; height: number } | null {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature)) return null;
  if (bytes.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function checkImage(bytes?: Buffer): QualityCheck {
  const max = WEIGHTS.image;
  if (!bytes) {
    return {
      id: "image",
      label: CHECK_LABELS.image,
      passed: true,
      score: max,
      max,
      detail: "Tidak dinilai (analisis brief tanpa berkas gambar).",
    };
  }
  const size = readPngSize(bytes);
  if (!size) {
    return {
      id: "image",
      label: CHECK_LABELS.image,
      passed: false,
      score: 0,
      max,
      detail: "Berkas bukan PNG yang valid.",
      recommendation: "Pastikan provider mengembalikan data PNG (bukan URL atau SVG).",
    };
  }
  const ratio = size.width / size.height;
  const ratioOk =
    Math.abs(ratio - THUMBNAIL_QUALITY.aspectRatio) < THUMBNAIL_QUALITY.aspectTolerance;
  const sizeOk =
    bytes.length >= THUMBNAIL_QUALITY.minBytes && bytes.length <= THUMBNAIL_QUALITY.maxBytes;
  const passed = ratioOk && sizeOk;
  const problems: string[] = [];
  if (!ratioOk) problems.push(`rasio ${size.width}x${size.height} bukan 16:9`);
  if (!sizeOk) problems.push(`ukuran ${bytes.length} byte di luar rentang 1 KB–15 MB`);
  return {
    id: "image",
    label: CHECK_LABELS.image,
    passed,
    score: passed ? max : 0,
    max,
    detail: passed
      ? `PNG ${size.width}x${size.height} (${bytes.length} byte) valid.`
      : problems.join("; "),
    recommendation: passed
      ? undefined
      : "Hasilkan ulang dengan size 16:9 dan periksa keluaran provider.",
  };
}

export function analyzeThumbnailQuality(input: {
  brief: ThumbnailBrief;
  image?: Buffer;
}): ThumbnailQuality {
  const { brief } = input;
  const text = [
    brief.imagePrompt,
    brief.prompt,
    brief.visualHook,
    brief.rationale,
    brief.titleSuggestion,
    brief.topic,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const promptText = [brief.imagePrompt, brief.prompt].filter(Boolean).join(" ").toLowerCase();
  const title = (brief.titleSuggestion ?? "").trim();

  const checks: QualityCheck[] = [
    checkText(
      "focal",
      text,
      [/\b(focal|single|satu|close-?up|subject|subjek|hero|focus|focused|unsur utama)\b/],
      [/\b(crowd|ramai|clutter|berantakan|many subjects|beberapa subjek)\b/],
      "Brief menentukan satu subjek fokus yang jelas.",
      "Brief belum menentukan subjek fokus tunggal.",
      "Tambahkan arahan 'one unmistakable focal subject' pada image prompt."
    ),
    checkText(
      "composition",
      text,
      [
        /\b(composition|komposisi|rule of thirds|negative space|hierarchy|hierarki|foreground|background|before.?after|diagonal|leading line|centered)\b/,
      ],
      [],
      "Brief memuat arahan komposisi/hierarki visual.",
      "Brief belum memuat arahan komposisi.",
      "Tambahkan arahan rule of thirds, negative space, atau hierarki visual."
    ),
    checkText(
      "contrast",
      text,
      [
        /\b(high contrast|contrast|kontras|cinematic lighting|bold colou?r|dark background|dramatic light|vibrant|backlit|terang)\b/,
      ],
      [/\b(low contrast|kontras rendah|flat lighting)\b/],
      "Brief memuat arahan kontras/pencahayaan kuat.",
      "Brief belum memuat arahan kontras.",
      "Tambahkan 'high contrast, cinematic lighting' pada image prompt."
    ),
    (() => {
      const positive = matchesAny(text, [
        /\b(readable at mobile|text-?free|minimal text|safe zone|no garbled|avoid garbled|tanpa teks|teks minimal)\b/,
      ]);
      const titleOk = title.length > 0 && title.length <= THUMBNAIL_QUALITY.maxTitleChars;
      const passed = positive && titleOk;
      const max = WEIGHTS.textPlacement;
      return {
        id: "textPlacement" as const,
        label: CHECK_LABELS.textPlacement,
        passed,
        score: passed ? max : positive || titleOk ? Math.round(max / 2) : 0,
        max,
        detail: passed
          ? `Arahan teks aman dan saran judul <= ${THUMBNAIL_QUALITY.maxTitleChars} karakter.`
          : `Arahan teks ${positive ? "ada" : "tidak ada"}; judul ${title.length} karakter.`,
        recommendation: passed
          ? undefined
          : `Tambahkan 'avoid garbled typography' dan batasi saran judul sampai ${THUMBNAIL_QUALITY.maxTitleChars} karakter.`,
      };
    })(),
    (() => {
      // Hilangkan frasa larangan sebelum mencari tanda pelanggaran, agar
      // "no logo / without watermark" tidak dihitung sebagai penggunaan logo.
      const unsafe = promptText.replace(
        /\b(no|without|avoid|tanpa)\s+(logos?|watermarks?|trademarks?|text|words|garbled typography|interface|borders)\b/g,
        " "
      );
      const positive = matchesAny(promptText, [
        /\b(no logo|no watermark|without logo|original|brand consistency|palette|tanpa logo)\b/,
      ]);
      const negative = matchesAny(unsafe, [
        /\b(logo|watermark|trademark|competitor|copy competitor|screenshot of)\b/,
      ]);
      const passed = positive && !negative;
      const max = WEIGHTS.brand;
      return {
        id: "brand" as const,
        label: CHECK_LABELS.brand,
        passed,
        score: passed ? max : positive ? Math.round(max / 2) : 0,
        max,
        detail: passed
          ? "Brief melarang logo/watermark dan menjaga orisinalitas."
          : negative
            ? "Brief memuat logo/watermark/karya kompetitor."
            : "Brief belum menjaga brand safety.",
        recommendation: passed
          ? undefined
          : "Tambahkan 'no logos, watermark, or copied competitor artwork'.",
      };
    })(),
    checkText(
      "enhancement",
      text,
      [
        /\b(sharp|crisp|clean background|high resolution|detailed|polished|upscal|de-?nois|tajam|latar bersih)\b/,
      ],
      [],
      "Brief memuat arahan ketajaman/latar bersih.",
      "Brief belum memuat arahan enhancement.",
      "Tambahkan 'sharp, clean uncluttered background' pada image prompt."
    ),
    checkImage(input.image),
  ];

  const score = checks.reduce((total, check) => total + check.score, 0);
  const criticalOk = THUMBNAIL_QUALITY.criticalChecks.every(
    (id) => checks.find((c) => c.id === id)?.passed
  );
  const passed = score >= THUMBNAIL_QUALITY.minScore && criticalOk;
  const failures = checks.filter((c) => !c.passed).map((c) => c.label);
  const summary = passed
    ? `Lulus (${score}/100). Semua pemeriksaan kritis terpenuhi.`
    : `Belum lulus (${score}/100). Perbaiki: ${failures.join(", ") || `skor minimum ${THUMBNAIL_QUALITY.minScore}`}.`;

  return { score, passed, checks, summary };
}
