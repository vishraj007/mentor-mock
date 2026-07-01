/**
 * Thin wrapper around Sarvam AI's REST endpoints.
 *
 * Models pinned to a known-working combo:
 *  - STT: saarika:v2.5
 *  - TTS: bulbul:v2 — valid speakers: anushka, abhilash, manisha, vidya, arya, karun, hitesh
 *         (meera/rupali are bulbul:v1-only and will 4xx against v2 — do not use them here)
 *
 * Auth: every request needs the `api-subscription-key` header.
 */

const SARVAM_BASE_URL = "https://api.sarvam.ai";
const SARVAM_API_KEY = process.env.SARVAM_API_KEY as string;

function sarvamHeaders(extra?: Record<string, string>) {
  if (!SARVAM_API_KEY) {
    throw new Error("SARVAM_API_KEY is not set");
  }
  return { "api-subscription-key": SARVAM_API_KEY, ...extra };
}

export interface TranscribeResult {
  transcript: string;
}

/**
 * Transcribes a single audio blob. Sync REST STT caps requests at ~30s of
 * audio — see transcribeChunks() if you need to handle longer answers.
 */
export async function transcribeAudio(
  file: Blob,
  filename = "audio.webm",
  languageCode = "unknown"
): Promise<TranscribeResult> {
  const form = new FormData();
  form.append("file", file, filename);
  form.append("language_code", languageCode); // "unknown" = auto-detect
  form.append("model", "saarika:v2.5");
  form.append("with_timestamps", "false");
  form.append("with_disfluencies", "false");

  const res = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
    method: "POST",
    headers: sarvamHeaders(),
    body: form,
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Sarvam STT failed (${res.status}): ${body}`);
  }

  const data = await res.json();
  return { transcript: data.transcript ?? "" };
}

/**
 * Transcribes a candidate answer that may be longer than ~30s by chunking.
 * Caller is responsible for splitting the recording into <=25s Blobs.
 */
export async function transcribeChunks(chunks: Blob[]): Promise<string> {
  const transcripts: string[] = [];
  for (const chunk of chunks) {
    const { transcript } = await transcribeAudio(chunk);
    if (transcript.trim()) transcripts.push(transcript.trim());
  }
  return transcripts.join(" ");
}

export type SarvamSpeaker =
  | "anushka"
  | "abhilash"
  | "manisha"
  | "vidya"
  | "arya"
  | "karun"
  | "hitesh";

export interface SynthesizeOptions {
  speaker?: SarvamSpeaker;
  targetLanguageCode?: string; // default en-IN
  pace?: number; // 0.5 - 2.0
  pitch?: number;
  loudness?: number;
}

/**
 * Splits text into chunks of up to maxLen characters, preferring sentence
 * boundaries (. ! ?) to avoid cutting mid-word or mid-sentence.
 */
function splitTextForTTS(text: string, maxLen = 490): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return [trimmed];

  const chunks: string[] = [];
  let remaining = trimmed;

  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      chunks.push(remaining);
      break;
    }

    // Find the last sentence-ending punctuation within maxLen
    let splitAt = -1;
    for (let i = maxLen - 1; i >= Math.floor(maxLen * 0.4); i--) {
      if (remaining[i] === "." || remaining[i] === "!" || remaining[i] === "?") {
        // Make sure this isn't a decimal point or abbreviation (naive check)
        if (i + 1 < remaining.length && remaining[i + 1] === " ") {
          splitAt = i + 1;
          break;
        }
        // End of string after punctuation
        if (i + 1 >= remaining.length) {
          splitAt = i + 1;
          break;
        }
      }
    }

    // Fallback: split at last space within maxLen
    if (splitAt === -1) {
      splitAt = remaining.lastIndexOf(" ", maxLen);
      if (splitAt === -1) splitAt = maxLen; // hard cut if no space found
    }

    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  return chunks.filter((c) => c.length > 0);
}

/**
 * Synthesizes a single chunk of text to base64 WAV audio via Sarvam bulbul:v2.
 */
async function synthesizeChunk(
  text: string,
  opts: SynthesizeOptions = {}
): Promise<string> {
  const res = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
    method: "POST",
    headers: sarvamHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      inputs: [text],
      target_language_code: opts.targetLanguageCode ?? "en-IN",
      speaker: opts.speaker ?? "anushka",
      pitch: opts.pitch ?? 0,
      pace: opts.pace ?? 1.0,
      loudness: opts.loudness ?? 1.5,
      speech_sample_rate: 22050,
      enable_preprocessing: true,
      model: "bulbul:v2",
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Sarvam TTS failed (${res.status}): ${body}`);
  }

  const data = await res.json();
  const audioBase64: string = data.audios?.[0];
  if (!audioBase64) throw new Error("Sarvam TTS returned no audio");
  return audioBase64;
}

/**
 * Converts the interviewer's spoken_response into a playable WAV (base64).
 * Handles text longer than bulbul:v2's ~500 char limit by splitting at
 * sentence boundaries, synthesizing each chunk, and concatenating the
 * raw PCM audio before re-encoding as a single WAV data-URL.
 */
export async function synthesizeSpeech(
  text: string,
  opts: SynthesizeOptions = {}
): Promise<string> {
  const chunks = splitTextForTTS(text);

  if (chunks.length === 1) {
    const audio = await synthesizeChunk(chunks[0], opts);
    return `data:audio/wav;base64,${audio}`;
  }

  // Synthesize all chunks in parallel for speed
  const audioChunks = await Promise.all(
    chunks.map((chunk) => synthesizeChunk(chunk, opts))
  );

  // Concatenate WAV files by extracting raw PCM data from each and
  // rebuilding a single WAV. All chunks share the same sample rate,
  // bit depth, and channel count since they come from the same model.
  const buffers = audioChunks.map((b64) => Buffer.from(b64, "base64"));
  const concatenated = concatenateWavBuffers(buffers);
  return `data:audio/wav;base64,${concatenated.toString("base64")}`;
}

/**
 * Concatenates multiple WAV files (same format) by stripping headers,
 * joining raw PCM data, and writing a single valid WAV header.
 */
function concatenateWavBuffers(wavBuffers: Buffer[]): Buffer {
  // WAV header is always 44 bytes for standard PCM format
  const HEADER_SIZE = 44;
  const pcmChunks: Buffer[] = [];
  let sampleRate = 22050;
  let numChannels = 1;
  let bitsPerSample = 16;

  for (const wav of wavBuffers) {
    if (wav.length <= HEADER_SIZE) continue;

    // Read format info from first valid WAV
    if (pcmChunks.length === 0 && wav.length > 34) {
      numChannels = wav.readUInt16LE(22);
      sampleRate = wav.readUInt32LE(24);
      bitsPerSample = wav.readUInt16LE(34);
    }

    pcmChunks.push(wav.subarray(HEADER_SIZE));
  }

  const totalPcmLength = pcmChunks.reduce((sum, b) => sum + b.length, 0);
  const header = Buffer.alloc(HEADER_SIZE);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;

  // RIFF header
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + totalPcmLength, 4);
  header.write("WAVE", 8);

  // fmt chunk
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);

  // data chunk
  header.write("data", 36);
  header.writeUInt32LE(totalPcmLength, 40);

  return Buffer.concat([header, ...pcmChunks]);
}

