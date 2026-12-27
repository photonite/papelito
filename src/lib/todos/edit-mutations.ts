import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/actions";
import type { Translate } from "@/i18n/translate";
import type { requireUser } from "@/lib/auth";
import { isUncertainMutationStatus } from "@/lib/form-operations/mutation-outcome";
import { readTodoForm } from "./form-values";
import { validateTodo } from "./validation";
import { inviteMentioned, takeBack } from "./mention-invites";

type Actor = Awaited<ReturnType<typeof requireUser>>;
const normalize = (s: string) => s.replace(/\r\n/g, "\n");

async function conflictState(supabase: Actor["supabase"], id: string, values: NonNullable<FormState["values"]>, t: Translate): Promise<FormState> {
  const { data } = await supabase.from("todos").select("description, description_version").eq("id", id).maybeSingle();
  if (!data) return { error: t("thisTodoIsNoLongerAvailableTo"), values };
  return {
    error: t("conflict"),
    values,
    conflict: { version: data.description_version, description: data.description ?? "" },
  };
}

export async function updateTodoMutation(id: string, form: FormData, { supabase }: Actor, t: Translate): Promise<FormState> {
  const values = readTodoForm(form);
  const invited = await inviteMentioned(supabase, id, values.description);
  if (!invited) return { error: t("mentionNotAllowed"), values };
  const saved = await saveTodo(id, form, values, invited.text, supabase, t);
  if (saved.error) await takeBack(supabase, saved.uncertain ? [] : invited.invites);
  return saved.error || !invited.invites.length ? saved : { ...saved, invites: invited.invites };
}

async function saveTodo(id: string, form: FormData, values: ReturnType<typeof readTodoForm>, text: string, supabase: Actor["supabase"], t: Translate): Promise<FormState> {
  const result = validateTodo({ ...values, description: text }, t);
  if (!result.ok) return { error: result.error, values };
  // A field saved on its own writes only its column, so a save that waited cannot put back what someone else changed meanwhile.
  const asked = String(form.get("only") ?? "");
  const only = asked === "title" || asked === "dueDate" || asked === "description" ? asked : "";
  const descriptionChanged = only ? only === "description" : normalize(values.description) !== normalize(String(form.get("baseDescription") ?? ""));
  const { description, ...rest } = result.value;
  const columns = only === "title" ? { title: rest.title } : only === "dueDate" ? { due_date: rest.due_date, ...("due_time" in rest && { due_time: rest.due_time, time_zone: rest.time_zone }), ...("repeat" in rest && { repeat: rest.repeat }) } : only === "description" ? { description } : descriptionChanged ? { ...rest, description } : rest;
  let query = supabase.from("todos").update(columns).eq("id", id);
  if (descriptionChanged) query = query.eq("description_version", Number(form.get("baseVersion")));
  const { data, error, status } = await query.select("id");
  if (error) return { error: error.code === "42501" ? t("mentionNotAllowed") : t("couldnTSaveTheTodoPleaseTry"), values, ...(isUncertainMutationStatus(status) && { uncertain: true }) };
  if (!data?.length) {
    return descriptionChanged
      ? conflictState(supabase, id, values, t)
      : { error: t("couldnTSaveTheTodoPleaseTry"), values };
  }
  revalidatePath("/", "layout");
  return { saved: Date.now() };
}

export async function updateDescriptionMutation(id: string, form: FormData, { supabase }: Actor, t: Translate): Promise<FormState> {
  const values = { title: "", description: readTodoForm(form).description, dueDate: "" };
  const invited = await inviteMentioned(supabase, id, values.description);
  if (!invited) return { error: t("mentionNotAllowed"), values };
  const takeBackAll = () => takeBack(supabase, invited.invites);
  const result = validateTodo({ ...values, description: invited.text, title: "unused" }, t);
  if (!result.ok) { await takeBackAll(); return { error: result.error, values }; }
  const { data, error, status } = await supabase.rpc("set_todo_description", {
    p_todo_id: id,
    p_description: result.value.description ?? "",
    p_version: Number(form.get("baseVersion")),
  });
  if (error) {
    if (!isUncertainMutationStatus(status)) await takeBackAll();
    return { error: error.code === "42501" ? t("mentionNotAllowed") : t("couldnTSaveTheDescriptionPleaseTry"), values, ...(isUncertainMutationStatus(status) && { uncertain: true }) };
  }
  if (!data) { await takeBackAll(); return conflictState(supabase, id, values, t); }
  revalidatePath("/", "layout");
  return { saved: Date.now(), ...(invited.invites.length && { invites: invited.invites }) };
}
