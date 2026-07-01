import { z } from "zod";
import type { InterviewType, Turn } from "@prisma/client";
import { groqJsonCompletion, type ChatMessage } from "./groq";
import { TYPE_CONFIG } from "./interviewPrompts";

const FeedbackSchema = z.object({
  overallScore: z.number().min(1).max(10),
  communicationScore: z.number().min(1).max(10),
  structureScore: z.number().min(1).max(10),
  depthScore: z.number().min(1).max(10),
  strengths: z.array(z.string()).min(1),
  weaknesses: z.array(z.string()).min(1),
  perQuestion: z.array(
    z.object({
      question: z.string(),
      answerSummary: z.string(),
      assessment: z.string(),
    })
  ),
  summary: z.string(),
});

export type FeedbackResult = z.infer<typeof FeedbackSchema>;

export async function generateFeedbackReport(params: {
  type: InterviewType;
  candidate: { name: string; jobRole: string; experienceLevel: string; resumeText?: string | null };
  turns: Pick<Turn, "speaker" | "content">[];
  tailoredTopics?: string[] | null;
}): Promise<FeedbackResult> {
  const { type, candidate, turns, tailoredTopics } = params;
  const cfg = TYPE_CONFIG[type];

  // Use the session's actual tailored topics if available, otherwise fall back
  // to the broad competency dimensions so the assessor at least knows the genre.
  const effectiveChecklist =
    tailoredTopics && tailoredTopics.length
      ? tailoredTopics
      : cfg.competencyDimensions;

  const transcriptText = turns
    .map((t) => `${t.speaker === "AI" ? "Interviewer" : "Candidate"}: ${t.content}`)
    .join("\n");

  const systemPrompt = `You are an expert interview assessor reviewing a completed ${type} mock interview
transcript for ${candidate.name}, a ${candidate.experienceLevel} candidate for a "${candidate.jobRole}" role.

Score honestly — this is a practice tool, so an inflated score helps no one. Base every score and claim ONLY
on what's in the transcript below; do not invent details the candidate didn't say.

Scoring dimensions (1-10 each):
- overallScore: holistic performance for this interview type
- communicationScore: clarity, structure of speech, conciseness
- structureScore: for BEHAVIORAL, STAR adherence; for TECHNICAL/SYSTEM_DESIGN, clarity of reasoning structure;
  for HR_CULTURE_FIT, coherence and self-awareness of answers
- depthScore: how deep the candidate went when probed — did they have substance behind the surface answer?

Also produce:
- strengths: 2-4 specific, evidence-based strengths (quote or closely paraphrase what they said)
- weaknesses: 2-4 specific, actionable areas to improve — be direct, not falsely encouraging
- perQuestion: for each distinct question/topic the interviewer raised, a short summary of what the candidate
  answered and a one-line assessment
- summary: 3-5 sentence holistic narrative, written directly to the candidate ("You..."), balanced but honest

This interview's topic checklist was: ${effectiveChecklist.join("; ")}.

TRANSCRIPT:
${transcriptText}

Respond with ONLY a single JSON object matching this exact shape, no markdown:
{
  "overallScore": <1-10>,
  "communicationScore": <1-10>,
  "structureScore": <1-10>,
  "depthScore": <1-10>,
  "strengths": ["..."],
  "weaknesses": ["..."],
  "perQuestion": [{"question": "...", "answerSummary": "...", "assessment": "..."}],
  "summary": "..."
}`;

  const messages: ChatMessage[] = [{ role: "system", content: systemPrompt }];
  const raw = await groqJsonCompletion(messages, { temperature: 0.4, maxTokens: 1800 });

  return FeedbackSchema.parse(JSON.parse(raw));
}

