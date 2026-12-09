"use server";

import { streamChannelGuide } from "@poynt/on-poynt-api/lib/channel-guide";
import {
  type ChannelGuideRequest,
  type ChannelGuideStream,
  channelGuideRequestSchema,
} from "@poynt/on-poynt-validators";
import { requireToolSession, streamAndSave } from "./stream-and-save";

/**
 * Server action: streamer en kanalanbefaling som en RSC streamable value og
 * lagrer den ferdige anbefalingen på serveren (se `streamAndSave`).
 */
export async function channelGuideStreamAction(input: ChannelGuideRequest) {
  const { userId, workspaceId } = await requireToolSession();

  const parsed = channelGuideRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Manglende eller ugyldige felt");
  }

  const { partialOutputStream } = await streamChannelGuide({
    userId,
    input: parsed.data,
  });

  return streamAndSave<ChannelGuideStream>({
    partialOutputStream,
    workspaceId,
    toolId: "channel-guide",
    title: "Kanalanbefaling",
    inputs: parsed.data,
    buildResult: (data) => ({
      channels: data.channels,
      reasoning: data.reasoning,
      nextSteps: data.nextSteps,
    }),
  });
}
