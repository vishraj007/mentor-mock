/**
 * Resume text extraction for Next.js App Router.
 *
 * Uses `unpdf` instead of `pdf-parse` — pdf-parse reads test fixture files
 * at import time which webpack bundles incorrectly in the App Router.
 * unpdf uses pdfjs-dist under the hood and is ESM-native / Next.js-safe.
 */

export async function extractResumeText(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());

  if (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  ) {
    // unpdf ships its own types; no @types/* package needed
    const { extractText } = await import("unpdf");
    const uint8 = new Uint8Array(buffer);
    const { text } = await extractText(uint8, { mergePages: true });
    return cleanAndTruncate(text);
  }

  // Plain text / markdown fallback
  return cleanAndTruncate(buffer.toString("utf-8"));
}

function cleanAndTruncate(raw: string): string {
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+\n/g, "\n")
    .trim();

  // Cap at 4000 chars — this string goes into every orchestrator prompt.
  const MAX = 4000;
  return cleaned.length > MAX
    ? cleaned.slice(0, MAX) + "\n[...truncated]"
    : cleaned;
}
