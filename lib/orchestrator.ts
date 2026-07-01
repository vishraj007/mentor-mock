import { z } from "zod";
import type { InterviewType, Turn } from "@prisma/client";
import { groqJsonCompletion, type ChatMessage } from "./groq";
import {
  buildOrchestratorSystemPrompt,
  CandidateProfile,
  DECISION_VALUES,
  TYPE_CONFIG,
} from "./interviewPrompts";

const CoverageTopicSchema = z.object({
  depth: z.number().min(0).max(3),
  followUpCount: z.number().min(0),
});

const OrchestratorOutputSchema = z.object({
  decision: z.enum(DECISION_VALUES),
  current_topic: z.string(),
  spoken_response: z.string().min(1),
  updated_coverage: z.object({
    topicsCovered: z.record(CoverageTopicSchema),
    turnCount: z.number(),
  }),
  reasoning: z.string().optional().default(""),
});

export type OrchestratorOutput = z.infer<typeof OrchestratorOutputSchema>;

export interface CoverageState {
  topicsCovered: Record<string, { depth: number; followUpCount: number }>;
  turnCount: number;
  maxTurns: number;
}

/**
 * The single most important function in this codebase: given the transcript
 * so far, decide what the interviewer says next. This is what makes the
 * interview "dynamic" rather than a fixed question bank.
 */
export async function getNextInterviewerTurn(params: {
  type: InterviewType;
  candidate: CandidateProfile;
  turns: Pick<Turn, "speaker" | "content">[];
  coverage: CoverageState;
  tailoredTopics?: string[] | null; // session.tailoredTopics, generated once at session start
}): Promise<OrchestratorOutput & { forcedClosing: boolean }> {
  const { type, candidate, turns, coverage, tailoredTopics } = params;

  // Hard safety net: never let the LLM keep the interview running forever,
  // independent of whether it "decides" to close on its own.
  const forceClosing = coverage.turnCount >= coverage.maxTurns;

  // Fall back to the static baseline if this session has no tailored topics
  // (e.g. generation failed at start, or the row predates this feature).
  const topics =
    tailoredTopics && tailoredTopics.length ? tailoredTopics : TYPE_CONFIG[type].competencyDimensions;

  const systemPrompt = buildOrchestratorSystemPrompt(type, candidate, forceClosing, topics);

  const transcriptMessages: ChatMessage[] = turns.map((t) => ({
    role: t.speaker === "AI" ? "assistant" : "user",
    content: t.content,
  }));

  const coverageContext: ChatMessage = {
    role: "user",
    content: `[SYSTEM CONTEXT — not spoken by the candidate]\nCurrent coverage state:\n${JSON.stringify(
      coverage
    )}\n\nDecide your next turn now, following the rules above. Respond with the JSON object only.`,
  };

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...transcriptMessages,
    coverageContext,
  ];

  const raw = await groqJsonCompletion(messages, { temperature: 0.6, maxTokens: 500 });

  let parsed: OrchestratorOutput;
  try {
    parsed = OrchestratorOutputSchema.parse(JSON.parse(raw));
  } catch (err) {
    // Defensive fallback: if the model returns malformed JSON, don't crash
    // the live interview — close gracefully instead of erroring out mid-call.
    console.error("Orchestrator JSON parse/validation failed:", err, raw);
    parsed = {
      decision: "CLOSING",
      current_topic: "wrap_up",
      spoken_response:
        `Thanks so much for your time today, ${candidate.name} — that's everything I needed. ` +
        `I'm putting together your feedback now.`,
      updated_coverage: {
        topicsCovered: coverage.topicsCovered,
        turnCount: coverage.turnCount + 1,
      },
      reasoning: "fallback after malformed model output",
    };
  }

  // Enforce the hard ceiling even if the model didn't self-select CLOSING.
  if (forceClosing && parsed.decision !== "CLOSING") {
    parsed = {
      ...parsed,
      decision: "CLOSING",
      spoken_response:
        `${parsed.spoken_response} That's actually a good place for us to wrap up — thanks for your time today, ` +
        `${candidate.name}. I'll have your feedback ready shortly.`,
    };
  }

  return { ...parsed, forcedClosing: forceClosing };
}