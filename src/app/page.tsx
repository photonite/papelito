export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 py-16">
      <div className="w-full rounded-sm border border-amber-200 bg-amber-100/90 p-8 shadow-md">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          Papelito
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-stone-700">
          The Next.js dev server is running with a minimal bootstrap shell because the original{" "}
          <code className="rounded bg-amber-200/70 px-1.5 py-0.5 text-xs">src/</code> and{" "}
          <code className="rounded bg-amber-200/70 px-1.5 py-0.5 text-xs">supabase/</code>{" "}
          directories were not present in this workspace.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-stone-700">
          Restore those directories to run the full Papelito application and apply the{" "}
          <code className="rounded bg-amber-200/70 px-1.5 py-0.5 text-xs">
            fetch-attachment-titles
          </code>{" "}
          OpenSpec change.
        </p>
      </div>
    </main>
  );
}
