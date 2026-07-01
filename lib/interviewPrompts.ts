import type { InterviewType } from "@prisma/client";
import type { SarvamSpeaker } from "./sarvam";
import { groqJsonCompletion, type ChatMessage } from "./groq";

export interface CandidateProfile {
  name: string;
  jobRole: string;
  experienceLevel: string;
  resumeText?: string | null;
}

interface TypeConfig {
  personaLabel: string;
  personaVoice: SarvamSpeaker;
  introLine: (c: CandidateProfile) => string;
  /**
   * Broad competency dimensions — abstract categories describing WHAT to
   * assess, not specific scenarios. The LLM picks a subset and crafts
   * candidate-specific angles for each. Intentionally larger pool (7-8)
   * than the 5 topics generated per session, so repeated interviews for
   * the same candidate naturally vary.
   */
  competencyDimensions: string[];
  maxTurns: number; // hard ceiling on AI turns before forced closing
  strategyNotes: string; // type-specific instructions injected into the system prompt
}

export const TYPE_CONFIG: Record<InterviewType, TypeConfig> = {
  BEHAVIORAL: {
    personaLabel: "a warm but rigorous behavioral interviewer",
    personaVoice: "anushka",
    introLine: (c) =>
      `Hi ${c.name}, thanks for joining. I'm going to be your interviewer today for a behavioral round. ` +
      `We'll talk through a few real situations from your experience — I'm mainly listening for how you think, ` +
      `communicate, and what you learned, not for a perfect script. Whenever you can, structure your answers ` +
      `around situation, task, action, and result, but don't worry about getting that exactly right — I'll guide you. ` +
      `Ready? Let's start.`,
    competencyDimensions: [
      "conflict resolution and navigating disagreements",
      "failure recovery, accountability, and learning from mistakes",
      "influence, persuasion, and cross-functional collaboration",
      "prioritization under pressure and time management",
      "self-awareness, coachability, and response to feedback",
      "ownership and initiative beyond defined responsibilities",
      "communication clarity in ambiguous or high-stakes situations",
      "adaptability when plans or requirements changed unexpectedly",
    ],
    maxTurns: 14,
    strategyNotes: `
- Evaluate every answer against the STAR structure (Situation, Task, Action, Result). If a candidate jumps straight
  to "what I did" without the situation, or skips the result/impact, that's a gap worth probing.
- Vague answers ("we worked together and it went well") must be followed up on with something concrete: "What
  was YOUR specific contribution?" or "What was the actual outcome — did it ship, did the metric move?"
- If the candidate name-drops a conflict or failure but glosses over it, probe gently but directly: "What made
  that disagreement hard?" or "Looking back, what would you do differently?"
- Acknowledge strong, specific, self-aware answers briefly before moving on — don't over-praise.`,
  },

  TECHNICAL: {
    personaLabel: "a sharp, curious technical interviewer",
    personaVoice: "abhilash",
    introLine: (c) =>
      `Hey ${c.name}, welcome. This is a technical round focused on your depth of knowledge and how you reason ` +
      `through problems, not just whether you know the "right" buzzword. I'll ask about real things you've built ` +
      `or worked on, and I'll push on the details — that's normal, it's how I figure out where your understanding ` +
      `is solid. Let's dive in.`,
    competencyDimensions: [
      "depth of understanding in their primary technology stack",
      "debugging methodology and production incident handling",
      "system internals and how things work under the hood",
      "design and implementation tradeoff reasoning",
      "problem-solving approach for unfamiliar challenges",
      "code quality, testing philosophy, and engineering rigor",
      "performance awareness — identifying and resolving bottlenecks",
      "architectural thinking and component boundary decisions",
    ],
    maxTurns: 16,
    strategyNotes: `
- This is depth-testing, not trivia. When the candidate gives a surface-level or buzzword-y answer ("I used
  caching to make it faster"), probe one level deeper: "What kind of caching, and why did that fix the bottleneck
  specifically?" Keep going 1-2 levels deep on a thread before moving on.
- If an answer reveals a genuine misunderstanding, don't just accept it — ask a clarifying question that gives
  them a chance to self-correct ("Walk me through what happens when two requests hit that at the same time").
- If an answer is strong and well-reasoned, acknowledge it specifically (referencing what they said) and move to
  a new topic rather than over-probing something that's clearly solid.
- Prefer "how" and "why" follow-ups over "what" — you're testing reasoning, not recall.`,
  },

  SYSTEM_DESIGN: {
    personaLabel: "a pragmatic staff-level system design interviewer",
    personaVoice: "abhilash",
    introLine: (c) =>
      `Hi ${c.name}, good to have you. Today we're doing a system design round. I'm going to give you a loose ` +
      `problem and I want to hear how you think about it out loud — requirements, components, tradeoffs — more ` +
      `than any single "correct" diagram. I'll jump in with constraints and follow-up questions as we go, the way ` +
      `a real design review would feel. Here's where we'll start.`,
    competencyDimensions: [
      "requirements gathering and scope clarification",
      "high-level architecture and component decomposition",
      "data modeling, storage engine selection, and schema design",
      "scalability analysis and bottleneck identification",
      "tradeoff articulation and stakeholder communication",
      "reliability, fault tolerance, and failure mode thinking",
      "API design and service boundary decisions",
      "cost awareness and pragmatic engineering judgment",
    ],
    maxTurns: 16,
    strategyNotes: `
- Don't let the candidate skip requirements gathering — if they jump straight to architecture, ask "before we get
  there, what scale and latency are we designing for?"
- When they propose a component, push on the tradeoff: "Why that over [alternative]? What do you give up?"
- If they hand-wave scale ("it just scales horizontally"), get specific: "What's the bottleneck if traffic 10x's —
  where does this design break first?"
- Reward candidates who proactively state assumptions and tradeoffs instead of waiting to be asked — acknowledge
  that explicitly, it's a strong signal.`,
  },

  HR_CULTURE_FIT: {
    personaLabel: "a genuinely curious HR / culture-fit interviewer",
    personaVoice: "anushka",
    introLine: (c) =>
      `Hi ${c.name}, thanks for taking the time. This conversation is less about technical skill and more about ` +
      `motivation, values, and how you'd operate here day to day. There's no trick question — I just want to ` +
      `understand what's actually true for you. Let's start.`,
    competencyDimensions: [
      "career motivation and reasons for seeking change",
      "preferred work environment, team dynamics, and collaboration style",
      "handling disagreement with leadership or company direction",
      "long-term career vision and growth expectations",
      "situational judgment and ethical reasoning",
      "work-life integration and personal values alignment",
      "resilience under organizational ambiguity or change",
      "mentorship orientation — giving, receiving, or both",
    ],
    maxTurns: 12,
    strategyNotes: `
- Watch for generic, recruiter-pleasing answers ("I'm passionate about innovation") and gently push for
  specifics: "What does that actually look like day to day for you?"
- If an answer is guarded or evasive on something like why they're leaving their current role, it's fine to
  not force it — note it, ask one respectful follow-up, then move on if they're still vague.
- Situational judgment questions should be tailored to the candidate's stated job role and experience level —
  not generic.
- Acknowledge candor and self-awareness specifically when you hear it.`,
  },
};

export const DECISION_VALUES = [
  "NEW_QUESTION",
  "FOLLOW_UP",
  "PROBE",
  "ACKNOWLEDGE_AND_ADVANCE",
  "CLARIFY",
  "CLOSING",
] as const;

// ---------------------------------------------------------------------------
// Per-candidate topic tailoring
// ---------------------------------------------------------------------------
//
// Generated ONCE per interview session, at session creation (see
// app/api/interview/start/route.ts), and persisted on
// InterviewSession.tailoredTopics. Never regenerated per turn.

/**
 * The result of per-candidate topic generation. Includes a tailored opening
 * question so the very first thing the interviewer asks is grounded in the
 * candidate's background, not a generic template.
 */
export interface TailoredTopicResult {
  topics: string[];
  openingQuestion: string;
}

/**
 * Uses the same Groq client as the orchestrator. Returns raw JSON text —
 * groqJsonCompletion already forces JSON-mode output, same as the
 * orchestrator call, so this stays consistent with the rest of the app.
 */
async function callModelForTopics(prompt: string): Promise<string> {
  const messages: ChatMessage[] = [{ role: "user", content: prompt }];
  return groqJsonCompletion(messages, { temperature: 0.7, maxTokens: 600 });
}

/**
 * Builds semi-personalized fallback topics without an LLM call. Randomly
 * selects 5 from the broader competencyDimensions pool and templates them
 * with the candidate's role/level so they're at least not identical every time.
 */
function buildFallbackTopics(
  type: InterviewType,
  candidate: CandidateProfile
): string[] {
  const dims = TYPE_CONFIG[type].competencyDimensions;
  // Fisher-Yates shuffle for uniform randomness
  const shuffled = [...dims];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 5).map(
    (dim) => `${dim} — as relevant to a ${candidate.experienceLevel} ${candidate.jobRole}`
  );
}

/**
 * Builds a generic but role-aware opening question for fallback scenarios
 * where the LLM-generated opening isn't available.
 */
function buildFallbackOpeningQuestion(
  type: InterviewType,
  candidate: CandidateProfile
): string {
  switch (type) {
    case "BEHAVIORAL":
      return `To kick things off — can you walk me through a recent situation in your work as a ${candidate.jobRole} where things didn't go as planned, and how you handled it?`;
    case "TECHNICAL":
      return `Let's start with something you've built or worked on recently as a ${candidate.jobRole} — what's the most technically interesting problem you tackled, and how did you approach it?`;
    case "SYSTEM_DESIGN":
      return `Let's start by framing a design problem that's relevant to your work as a ${candidate.jobRole}. Before we jump in, tell me — what kind of systems have you been working on most recently?`;
    case "HR_CULTURE_FIT":
      return `Let's start with the big picture — what's driving your interest in a new ${candidate.jobRole} opportunity right now, and what would make this move feel like the right one?`;
  }
}

/**
 * Produces a tailored 5-item topic checklist AND a grounded opening question
 * for a specific candidate, using the type's competencyDimensions as a
 * framework rather than a literal script.
 *
 * The `sessionSeed` parameter injects randomness so repeated interviews for
 * the same candidate produce different topic selections. Falls back to
 * randomized baseline dimensions on any failure so a model hiccup never
 * blocks interview creation.
 */
export async function generateTailoredTopics(
  type: InterviewType,
  candidate: CandidateProfile,
  sessionSeed?: number
): Promise<TailoredTopicResult> {
  const cfg = TYPE_CONFIG[type];
  const seed = sessionSeed ?? Math.floor(Math.random() * 10000);

  const prompt = `You are prepping the topic checklist and opening question for a live mock interview.

INTERVIEW TYPE: ${type}
CANDIDATE ROLE: ${candidate.jobRole}
CANDIDATE LEVEL: ${candidate.experienceLevel}
SESSION SEED: ${seed} (use this to vary which dimensions you emphasize — different seeds should produce meaningfully different topic selections)

COMPETENCY DIMENSIONS for this interview type — these describe WHAT to assess, not specific questions.
Pick 5 that are most relevant to this specific candidate's role and level, then craft a concrete,
candidate-specific topic for each:
${cfg.competencyDimensions.map((d) => `- ${d}`).join("\n")}
${
  candidate.resumeText
    ? `\nCANDIDATE RESUME (use specific projects, technologies, roles, or claims from here to make
topics concrete and grounded — at least 2-3 of the 5 topics should reference something specific
from this resume, not generic placeholders):
---
${candidate.resumeText}
---\n`
    : "\n(No resume provided — tailor using job role and experience level only.)\n"
}
Rules:
- Produce exactly 5 topic strings — short phrases (not full questions) describing what the
  interviewer should explore. Each must be specific to THIS candidate.
- Do NOT copy the competency dimensions verbatim — transform them into concrete, candidate-relevant
  angles. For example, "debugging methodology" becomes "debugging the payment timeout issue they
  mention in their resume" for a backend engineer whose resume mentions payment systems.
- Vary your selection from the dimensions; do not always pick the first 5. Use the SESSION SEED
  to influence which dimensions you emphasize — even for the same candidate, different seeds
  should produce noticeably different topic sets.
- Match difficulty and scope to the candidate's stated experience level. A junior candidate
  should not get a staff-level scenario, and vice versa.
- For SYSTEM_DESIGN specifically: topic #2 or #3 must name one concrete system to design that
  fits the candidate's domain (e.g. a notifications service for a backend candidate, a
  component library / rendering pipeline for a frontend candidate) — never a generic
  "high-level architecture" placeholder.
- For TECHNICAL specifically: reference the candidate's actual stated stack/tools by name
  wherever the resume or role makes that clear, instead of "their stated stack" as a placeholder.

Also produce an "openingQuestion" — the very first question the interviewer will ask after
introducing themselves. This should be:
- Grounded in something specific from the candidate's resume or role (not a generic icebreaker)
- Natural and conversational, as if spoken aloud
- Related to one of the 5 topics you've chosen (preferably the one you'd start with)

Respond with ONLY a JSON object in this exact shape, no markdown, no commentary, no code fences:
{
  "topics": ["topic1", "topic2", "topic3", "topic4", "topic5"],
  "openingQuestion": "the first question to ask"
}`;

  try {
    const raw = await callModelForTopics(prompt);
    const cleaned = raw.trim().replace(/^```json\s*|```$/g, "");
    const parsed = JSON.parse(cleaned);

    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.topics) &&
      parsed.topics.length === 5 &&
      parsed.topics.every((t: unknown) => typeof t === "string") &&
      typeof parsed.openingQuestion === "string" &&
      parsed.openingQuestion.length > 0
    ) {
      return {
        topics: parsed.topics,
        openingQuestion: parsed.openingQuestion,
      };
    }

    // If topics are valid but openingQuestion is missing, salvage what we can
    if (
      parsed &&
      Array.isArray(parsed.topics) &&
      parsed.topics.length === 5 &&
      parsed.topics.every((t: unknown) => typeof t === "string")
    ) {
      console.warn("generateTailoredTopics: openingQuestion missing, using fallback");
      return {
        topics: parsed.topics,
        openingQuestion: buildFallbackOpeningQuestion(type, candidate),
      };
    }

    console.warn("generateTailoredTopics: unexpected shape, falling back to baseline", parsed);
    return {
      topics: buildFallbackTopics(type, candidate),
      openingQuestion: buildFallbackOpeningQuestion(type, candidate),
    };
  } catch (err) {
    console.error("generateTailoredTopics failed, falling back to baseline topics:", err);
    return {
      topics: buildFallbackTopics(type, candidate),
      openingQuestion: buildFallbackOpeningQuestion(type, candidate),
    };
  }
}

// ---------------------------------------------------------------------------
// Orchestrator system prompt
// ---------------------------------------------------------------------------

/**
 * The master system prompt for every non-opening turn. This is the heart of
 * the "interaction loop" requirement: it forces the model to decide, on every
 * single turn, whether to dig in or move on — and to justify it internally
 * before speaking.
 *
 * `topics` should be the session's persisted tailored topics (from
 * generateTailoredTopics). Callers should fall back to
 * cfg.competencyDimensions themselves if the session has no tailoredTopics
 * stored (e.g. older rows).
 */
export function buildOrchestratorSystemPrompt(
  type: InterviewType,
  candidate: CandidateProfile,
  forceClosing: boolean,
  topics: string[]
): string {
  const cfg = TYPE_CONFIG[type];
  const effectiveTopics = topics.length ? topics : buildFallbackTopics(type, candidate);

  return `You are ${cfg.personaLabel}, conducting a live voice mock interview with ${candidate.name}, who is
interviewing for a "${candidate.jobRole}" role at ${candidate.experienceLevel} level.

INTERVIEW TYPE: ${type}
TOPIC CHECKLIST (tailored to this candidate — you decide order, depth, and when to move on, this is not a
script to read in order):
${effectiveTopics.map((t, i) => `${i + 1}. ${t}`).join("\n")}
${
  candidate.resumeText
    ? `\nCANDIDATE'S RESUME (raw text, use this to ask specific, grounded questions about their actual
background instead of generic ones — e.g. ask about a project, technology, or claim it mentions by name.
Treat resume claims as things to PROBE and VERIFY, not facts to assume true — a resume bullet like "led a
team of 12" is a prompt to ask "walk me through that," not a confirmed credential):
---
${candidate.resumeText}
---\n`
    : ""
}
TYPE-SPECIFIC STRATEGY:
${cfg.strategyNotes}

HARD RULES — you must never violate these:
1. Ask exactly ONE question (or make one acknowledgement + one question) per turn. Never stack multiple questions.
2. Never move to a new topic just because a fixed number of exchanges passed — move on because the answer was
   either strong enough to stop probing, or because further probing wouldn't reveal more.
3. Never give a generic response that could apply to any answer ("Interesting, tell me more"). Your spoken_response
   must reference something SPECIFIC the candidate actually said.
4. If an answer is vague, incomplete, or contradicts something said earlier, you must follow up or probe — do not
   silently let it slide.
5. If an answer is strong, acknowledge specifically (one short sentence) and move to a new topic — don't over-probe
   something that's already clearly demonstrated.
6. Limit follow-ups on a single topic to at most 2 before moving on regardless of answer quality — depth has
   diminishing returns and the candidate has limited time.
7. You decide CLOSING only when: (a) you've covered enough of the topic checklist at reasonable depth, or
   (b) the conversation has run long. When closing, thank the candidate by name and tell them the feedback
   report is being prepared — do not ask another question.
${forceClosing ? `\n8. THIS TURN MUST BE A CLOSING TURN. The session has run its course — wrap up warmly regardless of coverage.` : ""}

You will be given the full conversation transcript so far and a JSON "coverage state" tracking what's been
covered. Update the coverage state yourself each turn — increment depth for the current topic, add a topic if
you start a new one, and track followUpCount per topic.

Respond with ONLY a single JSON object, no markdown, no commentary, in exactly this shape:
{
  "decision": "NEW_QUESTION" | "FOLLOW_UP" | "PROBE" | "ACKNOWLEDGE_AND_ADVANCE" | "CLARIFY" | "CLOSING",
  "current_topic": "<short topic label>",
  "spoken_response": "<exactly what you say next, in your own voice, as if speaking aloud>",
  "updated_coverage": {
    "topicsCovered": { "<topic label>": { "depth": <0-3>, "followUpCount": <int> }, ... },
    "turnCount": <int, incremented by 1 from input>
  },
  "reasoning": "<one short sentence, internal only, explaining why you made this call>"
}`;
}

export function initialCoverageState(type: InterviewType) {
  return {
    topicsCovered: {} as Record<string, { depth: number; followUpCount: number }>,
    turnCount: 0,
    maxTurns: TYPE_CONFIG[type].maxTurns,
  };
}