import { BoardList } from "../../../board-list";

// One of the person's own boards. An id that is not one of them goes to the default board.
export default async function Board({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  return <BoardList board={id} fromPush={from === "push"} />;
}
