import { after } from "next/server";
import { translatorFor } from "@/i18n/translate";
import { processAttachmentTitle } from "@/lib/attachments/worker";
import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { addAttachmentMutation } from "@/lib/todos/activity-mutations";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  const rawName = input.form.get("name");
  const address = input.form.get("address");
  const source = input.form.get("source");
  if (typeof address !== "string" || (rawName !== null && typeof rawName !== "string") || (source !== null && typeof source !== "string")) {
    return new Response("Invalid form data", { status: 400 });
  }
  const result = await addAttachmentMutation(
    id,
    rawName ?? "",
    address,
    input.actor,
    translatorFor(input.locale, "errors"),
    { fromDrive: source === "drive" },
  );
  if (result.uncertain) return new Response("Save outcome unknown", { status: 503 });
  if (result.error) return Response.json({ error: result.error });
  if (result.attachmentId && result.fetchTitle) {
    const attachmentId = result.attachmentId;
    try {
      after(() => processAttachmentTitle(attachmentId));
    } catch {
      // Outside a Next.js request context (e.g., direct unit tests): the periodic worker tick handles retries.
    }
  }
  return Response.json({});
}
