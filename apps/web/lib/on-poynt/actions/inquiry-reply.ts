"use server";

import { streamInquiryReply } from "@poynt/on-poynt-api/lib/inquiry-reply";
import {
  type InquiryReplyRequest,
  type InquiryReplyStream,
  inquiryReplyRequestSchema,
} from "@poynt/on-poynt-validators";
import { requireToolSession, streamAndSave } from "./stream-and-save";

/**
 * Server action: streamer 2-3 svarvarianter som en RSC streamable value og
 * lagrer svaret på serveren (se `streamAndSave`).
 */
export async function inquiryReplyStreamAction(input: InquiryReplyRequest) {
  const { userId, workspaceId } = await requireToolSession();

  const parsed = inquiryReplyRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Manglende eller ugyldige felt");
  }

  const { partialOutputStream } = await streamInquiryReply({
    userId,
    input: parsed.data,
  });

  return streamAndSave<InquiryReplyStream>({
    partialOutputStream,
    workspaceId,
    toolId: "inquiry-reply",
    title: "Svar på henvendelse",
    inputs: parsed.data,
    buildResult: (data) => ({
      detectedSentiment: data.detectedSentiment,
      summary: data.summary,
      variants: data.variants,
      tips: data.tips,
    }),
  });
}
