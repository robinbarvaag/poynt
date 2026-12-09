import { adminRouter } from "./routers/admin";
import { aiRouter } from "./routers/ai";
import { chatRouter } from "./routers/chat";
import { courseProgressRouter } from "./routers/course-progress";
import { declineFeedbackRouter } from "./routers/decline-feedback";
import { feedbackRouter } from "./routers/feedback";
import { industryRouter } from "./routers/industry";
import { membershipRouter } from "./routers/membership";
import { socialRouter } from "./routers/social";
import { taskRouter } from "./routers/task";
import { toolResultRouter } from "./routers/tool-result";
import { workspaceRouter } from "./routers/workspace";
import { workspaceProfileRouter } from "./routers/workspace-profile";
import { router } from "./trpc";

/**
 * This is the primary router for the On Poynt API.
 *
 * All routers added in ./routers should be manually added here.
 */
export const appRouter = router({
  ai: aiRouter,
  workspace: workspaceRouter,
  industry: industryRouter,
  admin: adminRouter,
  workspaceProfile: workspaceProfileRouter,
  toolResult: toolResultRouter,
  task: taskRouter,
  membership: membershipRouter,
  declineFeedback: declineFeedbackRouter,
  feedback: feedbackRouter,
  chat: chatRouter,
  courseProgress: courseProgressRouter,
  social: socialRouter,
});

// Export type definition of API
export type AppRouter = typeof appRouter;
