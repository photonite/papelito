import { revalidatePath } from "next/cache";
import type { CommentResult } from "@/app/actions";
import type { Translate } from "@/i18n/translate";
import type { requireUser } from "@/lib/auth";
import { isUncertainMutationStatus } from "@/lib/form-operations/mutation-outcome";
import { isKind } from "./kinds";
import { COMMENT_MAX, googleFile, isBlank } from "./timeline";
import { MENTION_MAX, mentionsIn, shownLength } from "@/lib/mentions";
import { inviteMentioned, takeBack, type MentionInvite } from "./mention-invites";
import type { OccurrenceState } from "./repeat";
import { isCalendarDate, validateTodo } from "./validation";
import type { Status } from "./view";

type Actor = Awaited<ReturnType<typeof requireUser>>;

export async function addSubtaskMutation(parentId: string, title: string, kind: string, { supabase }: Actor, t: Translate): Promise<{ error?: string; uncertain?: boolean }> {
  if (!isKind(kind)) return { error: t("couldnTAddTheSubtaskPleaseTry") };
  const result = validateTodo({ title, description: "", dueDate: "" }, t);
  if (!result.ok) return { error: result.error };
  const { error, status } = await supabase.rpc("add_subtask", { p_parent_id: parentId, p_title: result.value.title, p_kind: kind });
  if (error) return { error: error.code === "23514" ? t("subtasksCanTGoAnyDeeperThan") : t("couldnTAddTheSubtaskPleaseTry"), ...(isUncertainMutationStatus(status) && { uncertain: true }) };
  revalidatePath("/", "layout");
  return {};
}

export async function deleteSubtaskMutation(id: string, { supabase }: Actor) {
  const { data, error } = await supabase.from("todos").delete().eq("id", id).select("id");
  if (error || !data?.length) throw new Error("Couldn't delete the subtask.");
  revalidatePath("/", "layout");
}

export async function setKindMutation(id: string, kind: string, { supabase }: Actor) {
  if (!isKind(kind)) throw new Error("Couldn't change what this is.");
  const { error } = await supabase.rpc("set_card_kind", { p_todo_id: id, p_kind: kind });
  if (error) throw new Error("Couldn't change what this is.");
  revalidatePath("/", "layout");
}

export function isStatus(value: unknown): value is Status {
  return value === "open" || value === "accepted" || value === "in_progress" || value === "done";
}

export async function setStatusMutation(id: string, status: Status, { supabase }: Actor) {
  if (!isStatus(status)) throw new Error("Couldn't update the todo.");
  const { error } = await supabase.rpc("set_todo_status", { p_todo_id: id, p_status: status });
  if (error) throw new Error("Couldn't update the todo.");
  revalidatePath("/", "layout");
}

export async function undoCompleteMutation(id: string, { supabase }: Actor) {
  const { data, error } = await supabase.rpc("undo_complete", { p_todo_id: id });
  if (error) throw new Error("Couldn't undo that.");
  revalidatePath("/", "layout");
  return data === true;
}

export const isOccurrenceState = (value: unknown): value is OccurrenceState | null => value === null || value === "done" || value === "skipped";

/** Marks one occurrence of a series done or skipped, or clears it (null). The database checks the date falls on the rule. */
export async function setOccurrenceMutation(id: string, date: string, state: OccurrenceState | null, { supabase }: Actor) {
  if (!isCalendarDate(date) || !isOccurrenceState(state)) throw new Error("Couldn't update the occurrence.");
  const { error } = await supabase.rpc("set_occurrence", { p_series_id: id, p_on: date, p_state: state });
  if (error) throw new Error("Couldn't update the occurrence.");
  revalidatePath("/", "layout");
}

/** The card that holds what is written in one occurrence, made the first time. */
export async function occurrenceCardMutation(id: string, date: string, { supabase }: Actor): Promise<string> {
  if (!isCalendarDate(date)) throw new Error("Couldn't open the occurrence.");
  const { data, error } = await supabase.rpc("occurrence_card", { p_series_id: id, p_on: date });
  if (error || typeof data !== "string") throw new Error("Couldn't open the occurrence.");
  revalidatePath("/", "layout");
  return data;
}

function commentProblem(body: string, t: Translate): CommentResult | null {
  // A mention counts as one character.
  const length = shownLength(body.replace(/\r\n/g, "\n").trim());
  if (isBlank(body)) return { error: t("writeSomethingFirst") };
  if (length > COMMENT_MAX) return { error: t("commentMax", { max: COMMENT_MAX }) };
  if (mentionsIn(body).length > MENTION_MAX) return { error: t("tooManyMentions", { max: MENTION_MAX }) };
  return null;
}

export async function addCommentMutation(todoId: string, body: string, { supabase }: Actor, t: Translate): Promise<CommentResult> {
  const invited = await inviteMentioned(supabase, todoId, body);
  if (!invited) return { error: t("mentionNotAllowed") };
  const invalid = commentProblem(invited.text, t);
  if (invalid) { await takeBack(supabase, invited.invites); return invalid; }
  const { error, status } = await supabase.rpc("add_comment", { p_todo_id: todoId, p_body: invited.text });
  if (error) {
    if (!isUncertainMutationStatus(status)) await takeBack(supabase, invited.invites);
    return { error: error.code === "42501" ? t("mentionNotAllowed") : t("couldnTPostYourCommentPleaseTry"), ...(isUncertainMutationStatus(status) && { uncertain: true }) };
  }
  revalidatePath("/", "layout");
  return invited.invites.length ? { invites: invited.invites } : {};
}

export async function editCommentMutation(id: number, body: string, { supabase }: Actor, t: Translate): Promise<CommentResult> {
  let invited = { text: body, invites: [] as MentionInvite[] };
  if (body.includes("@[e:")) {
    const { data: entry } = await supabase.from("todo_entries").select("todo_id").eq("id", id).maybeSingle();
    const found = entry && await inviteMentioned(supabase, entry.todo_id, body);
    if (!found) return { error: t("mentionNotAllowed") };
    invited = found;
  }
  const invalid = commentProblem(invited.text, t);
  if (invalid) { await takeBack(supabase, invited.invites); return invalid; }
  const { data, error, status } = await supabase.rpc("edit_comment", { p_id: id, p_body: invited.text });
  if (error || !data) {
    if (!(error && isUncertainMutationStatus(status))) await takeBack(supabase, invited.invites);
    return { error: error?.code === "42501" ? t("mentionNotAllowed") : t("couldnTSaveYourCommentPleaseTry"), ...(error && isUncertainMutationStatus(status) && { uncertain: true }) };
  }
  revalidatePath("/", "layout");
  return invited.invites.length ? { invites: invited.invites } : {};
}

export async function deleteCommentMutation(id: number, { supabase }: Actor, t: Translate): Promise<CommentResult> {
  const { data, error, status } = await supabase.rpc("delete_comment", { p_id: id });
  if (error || !data) return { error: t("couldnTDeleteTheCommentPleaseTry"), ...(error && isUncertainMutationStatus(status) && { uncertain: true }) };
  revalidatePath("/", "layout");
  return {};
}

export async function addAttachmentMutation(
  todoId: string,
  name: string,
  address: string,
  { supabase }: Actor,
  t: Translate,
  options: { fromDrive?: boolean } = {},
): Promise<{ error?: string; uncertain?: boolean; attachmentId?: string; fetchTitle?: boolean }> {
  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return { error: t("enterAWebAddressLikeHttpsExample") };
  }
  if (!["http:", "https:"].includes(url.protocol) || url.href.length > 2048) return { error: t("enterAWebAddressLikeHttpsExample") };
  const isDriveUrl = googleFile(url) !== null;
  const keepDriveName = Boolean(options.fromDrive && isDriveUrl && name.trim());
  const label = [...(keepDriveName ? name.trim() : url.hostname)].slice(0, 200).join("");
  const fetchTitle = !isDriveUrl;
  const { data, error, status } = await supabase.rpc("add_attachment", {
    p_todo_id: todoId,
    p_name: label,
    p_url: url.href,
    p_fetch_title: fetchTitle,
  });
  if (error) return { error: error.code === "54000" ? t("aTodoCanHaveAttachmentsRemoveOne") : t("couldnTAttachThatPleaseTryAgain"), ...(isUncertainMutationStatus(status) && { uncertain: true }) };
  revalidatePath("/", "layout");
  return { ...(typeof data === "string" && { attachmentId: data }), fetchTitle };
}

export async function removeAttachmentMutation(id: string, { supabase }: Actor) {
  const { data, error } = await supabase.rpc("remove_attachment", { p_id: id });
  if (error || !data) throw new Error("Couldn't remove the attachment.");
  revalidatePath("/", "layout");
}
