export const readTodoForm = (form: FormData) => ({
  title: String(form.get("title") ?? ""),
  description: String(form.get("description") ?? ""),
  dueDate: String(form.get("dueDate") ?? ""),
  // Sent with the date by the date field; a form without them leaves the card's time, zone and rule alone.
  ...(form.has("dueTime") && { dueTime: String(form.get("dueTime")), timeZone: String(form.get("timeZone") ?? "") }),
  ...(form.has("repeat") && { repeat: String(form.get("repeat")) }),
  ...(form.has("color") && { color: String(form.get("color")) }),
  ...(form.has("paper") && { paper: String(form.get("paper")) }),
});
