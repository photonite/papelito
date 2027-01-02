/** Everything `toTodo` needs, for both the list and a todo's own screen. */
export const TODO_COLUMNS =
  "id, owner_id, kind, title, color, paper, description, description_version, due_date, due_time, time_zone, repeat, occurrence_date, status, created_at, card_occurrences(on_date, state), todo_pins(user_id), todo_frames(frame), todo_sizes(size), todo_members(user_id, joined_at, ended_at), todo_invites!todo_invites_todo_id_fkey(id, invited_email, accepted_at, declined_at, revoked_at), todo_links(revoked_at), todo_assignees(user_id), todo_invite_assignees(invite_id), todo_attachments(id, name, url, icon, added_by, created_at), reminders(id, mode, zone, at, first_date, first_time, repeat, offset_minutes, offset_days, time_of_day)";

// The board, the flags and a card's screen render together and read these with the same columns, so Next sends each
// request once per page.
export const BOARD_CARD_COLUMNS =
  "todo_id, board_id, shared_pinned, shared_position, shared_frame, shared_size";
export const BOARD_PREFERENCE_COLUMNS =
  "sort, unsorted_sort, default_name, default_color, default_surface, default_surface_tint";
/** Read-only RPCs sent as GET, so the copies in one page are merged too. */
export const AS_GET = { get: true } as const;
