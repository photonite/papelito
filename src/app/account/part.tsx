import { Icon, type IconName } from "@/components/ui/icon";

/** One part of the Account page, on its own note: an icon, a handwritten heading, then what it holds. */
export function Part({ id, icon, title, children }: { id: string; icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="note paper flex flex-col gap-3 p-5 text-sm leading-6">
      <h2 id={id} className="flex items-center gap-2 font-hand text-xl">
        <Icon e={icon} className="size-6" />
        {title}
      </h2>
      {children}
    </section>
  );
}
