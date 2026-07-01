# Interloop — AI Mock Interview Platform

Voice-only mock interview platform. Candidates talk through a real interview;
an AI interviewer listens, decides whether to follow up, probe, or move on,
and closes with a structured feedback report.

**Stack:** Next.js (App Router, frontend + API routes) · PostgreSQL on Neon ·
Prisma · JWT auth · Groq (LLM orchestration) · Sarvam AI (STT + TTS)

## Architecture at a glance

```
Candidate speaks (browser MediaRecorder)
        │  audio blob
        ▼
POST /api/interview/respond
        │  1. Sarvam STT → transcript
        │  2. lib/orchestrator.ts → Groq decides: follow up / probe / move on / close
        │  3. Sarvam TTS → interviewer's spoken reply
        ▼
Candidate hears the reply, repeats
        │
        ▼  (on close)
POST /api/interview/feedback → Groq scores the full transcript → FeedbackReport
```

The core "interaction loop" requirement lives in **`lib/orchestrator.ts`** and
**`lib/interviewPrompts.ts`** — on every turn, the model is forced to look at
the actual transcript + a coverage-tracking JSON object and emit a structured
decision (`FOLLOW_UP`, `PROBE`, `ACKNOWLEDGE_AND_ADVANCE`, `CLARIFY`,
`NEW_QUESTION`, or `CLOSING`) along with the next thing it says. There is no
hardcoded question bank — only a per-type *competency checklist* the model
uses to decide what's left to cover.

## Project layout

```
app/
  api/auth/{signup,login}/route.ts        JWT auth
  api/interview/start/route.ts             creates session, deterministic opening
  api/interview/respond/route.ts           the core loop: STT → orchestrator → TTS
  api/interview/end/route.ts                manual end
  api/interview/feedback/route.ts           generates/returns the report
  api/interview/sessions/route.ts           history for the dashboard
  (pages) signup, login, dashboard, interview/[sessionId], feedback/[sessionId]
lib/
  prisma.ts, auth.ts                       infra
  groq.ts                                  Groq chat-completions wrapper (JSON mode)
  sarvam.ts                                Sarvam STT + TTS wrappers
  interviewPrompts.ts                      persona + topic checklist + system prompt per type
  orchestrator.ts                          the turn-by-turn decision loop
  feedback.ts                              end-of-session scoring
prisma/schema.prisma                       User, InterviewSession, Turn, FeedbackReport
```

## Setup

### 1. Database — Neon Postgres

1. Create a project at [neon.tech](https://neon.tech).
2. Grab **two** connection strings from the Neon dashboard: the pooled one
   (`?pgbouncer=true`) for `DATABASE_URL`, and the direct one for
   `DIRECT_URL` (Prisma needs the direct connection for schema pushes/migrations).

### 2. API keys

- **Groq**: create a key at [console.groq.com](https://console.groq.com/keys).
- **Sarvam AI**: create a key at [dashboard.sarvam.ai](https://dashboard.sarvam.ai).
  > Note: `llama-3.3-70b-versatile` was deprecated by Groq on 2026-06-17. This
  > project uses `openai/gpt-oss-120b` instead (set in `lib/groq.ts`) — swap the
  > `GROQ_MODEL` constant if you want a different model.

### 3. Environment variables

```bash
cp .env.example .env
```

Fill in `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (any long random string —
e.g. `openssl rand -base64 32`), `GROQ_API_KEY`, `SARVAM_API_KEY`.

### 4. Install and push the schema

```bash
npm install
npx prisma db push      # creates tables on Neon from prisma/schema.prisma
```

### 5. Run it

```bash
npm run dev
```

Open `http://localhost:3000`, sign up, pick an interview type, and talk.

> Browser note: `MediaRecorder` requires a secure context (HTTPS) in
> production, but `http://localhost` is exempt, so local dev works without TLS.

## Known limitations / next steps

- **Answer length**: Sarvam's sync STT REST endpoint caps audio at 30 seconds
  per request. The current frontend records one continuous answer per turn —
  fine for most spoken answers, but a candidate who rambles past ~30s will
  have their transcript cut off. `lib/sarvam.ts` already exposes
  `transcribeChunks()` for client-side chunked recording; wiring the frontend
  to auto-split a long recording into ≤25s chunks (or switching to Sarvam's
  Batch API for this call) is the natural next step.
- **Streaming**: STT/TTS currently happen in one request/response round trip
  per turn, not via Sarvam's WebSocket streaming APIs. That's the right
  tradeoff for an MVP (simpler, fewer moving parts) but adds latency — a
  follow-up could move to streaming STT for live captions and streaming TTS
  to start playback before the full reply is synthesized.
- **Single language**: STT is set to auto-detect (`language_code: "unknown"`)
  and TTS defaults to `en-IN`. Sarvam supports 10+ Indian languages on both
  ends if you want to localize the interviewer's voice to match the candidate.

## Cost shape (rough, for the cost-analysis ask)

Per ~15-turn interview (one candidate session):
- **Groq**: ~15 orchestrator calls (~600 tokens out each) + 1 feedback call
  (~1,800 tokens out). On `openai/gpt-oss-120b` pricing this is a few cents
  per full interview — LLM cost is not the bottleneck here.
- **Sarvam STT**: ~15 transcription calls, billed per request/duration on the
  REST tier.
- **Sarvam TTS**: ~16 synthesis calls (opening + 15 replies), billed per
  character — interviewer turns are kept short by design (one question or one
  acknowledgement + one question), which keeps this cheap.
- Check current per-unit pricing at `docs.sarvam.ai/api-reference-docs/pricing`
  and `groq.com/pricing` before estimating at scale — both have changed
  recently and rates are usage-tier dependent.

## Why these specific design choices

- **Deterministic opening, dynamic everything else**: the opening line is
  templated (not LLM-generated) because it's cheap, 100% reliable, and the
  assignment only requires it to *introduce role + scope* — spending an LLM
  call on something this constrained isn't worth the latency or cost.
- **Hard turn ceiling + max-2-follow-ups-per-topic**: without this, a model
  optimizing for "thoroughness" will happily probe the same answer five times.
  The system prompt encodes this explicitly, and `orchestrator.ts` also
  enforces a hard ceiling server-side so a bad model output can't trap a
  candidate in an infinite interview.
- **JSON-mode decisions over freeform text**: forcing `{decision, current_topic,
  spoken_response, updated_coverage, reasoning}` makes "did it actually decide
  to follow up vs move on" auditable and testable, instead of trying to infer
  intent from prose after the fact.
