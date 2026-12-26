import type { Status } from "@/lib/todos/view";
import { postTrackedSave } from "./client-request";
import type { SaveOutcome } from "./operation-owner";

export const statusScope = (id: string) => `todo-status:${id}`;

type Errors = { authentication: string; rejected: string };

async function post(path: string, body: FormData, token: string, locale: string, errors: Errors): Promise<SaveOutcome<Response>> {
  const response = await postTrackedSave(path, token, locale, body);
  if (response.status === 401) return { status: "failed", error: errors.authentication };
  if (response.status >= 400 && response.status < 500) return { status: "failed", error: errors.rejected };
  if (!response.ok) return { status: "unknown" };
  return { status: "succeeded", value: response };
}

/** Sets a note's status as a tracked save, which does not make other actions wait for it as a server action would. */
export async function sendStatus(id: string, status: Status, token: string, locale: string, errors: Errors): Promise<SaveOutcome<void>> {
  const body = new FormData();
  body.set("status", status);
  const outcome = await post(`/api/form-saves/todos/${id}/status`, body, token, locale, errors);
  return outcome.status === "succeeded" ? { status: "succeeded", value: undefined } : outcome;
}

/** Takes back a completion. The value says whether there was one to take back. */
export async function sendUndoComplete(id: string, token: string, locale: string, errors: Errors): Promise<SaveOutcome<boolean>> {
  const outcome = await post(`/api/form-saves/todos/${id}/undo-complete`, new FormData(), token, locale, errors);
  if (outcome.status !== "succeeded") return outcome;
  const result: unknown = await outcome.value.json().catch(() => null);
  if (!result || typeof result !== "object" || !("undone" in result) || typeof result.undone !== "boolean") return { status: "unknown" };
  return { status: "succeeded", value: result.undone };
}

export const occurrenceScope = (id: string) => `todo-occurrence:${id}`;

/** Marks one occurrence of a series done or skipped, or clears it (null). */
export async function sendOccurrence(id: string, date: string, state: "done" | "skipped" | null, token: string, locale: string, errors: Errors): Promise<SaveOutcome<void>> {
  const body = new FormData();
  body.set("date", date);
  body.set("state", state ?? "");
  const outcome = await post(`/api/form-saves/todos/${id}/occurrence`, body, token, locale, errors);
  return outcome.status === "succeeded" ? { status: "succeeded", value: undefined } : outcome;
}

/** The id of the card holding one occurrence's content, made the first time it is asked for. */
export async function sendOccurrenceCard(id: string, date: string, token: string, locale: string, errors: Errors): Promise<SaveOutcome<string>> {
  const body = new FormData();
  body.set("date", date);
  const outcome = await post(`/api/form-saves/todos/${id}/occurrence-card`, body, token, locale, errors);
  if (outcome.status !== "succeeded") return outcome;
  const result: unknown = await outcome.value.json().catch(() => null);
  return result && typeof result === "object" && "id" in result && typeof result.id === "string" ? { status: "succeeded", value: result.id } : { status: "unknown" };
}
