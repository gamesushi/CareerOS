import { resumeGenerateInput } from "@careeros/shared";
import { handler, ok, parseBody, requireUser } from "@/lib/api";
import { startResumeGeneration } from "@/lib/resume-generation";

export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const input = await parseBody(req, resumeGenerateInput);
  const { resumeId } = await startResumeGeneration(userId, {
    resumeType: input.resumeType,
    templateId: input.templateId,
    jdId: input.jdId ?? null,
  });
  return ok({ resumeId }, 202);
});
