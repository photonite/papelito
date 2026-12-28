import { Suspense } from "react";
import { AppFrame } from "@/components/app-frame";
import { BoardSkeleton } from "@/components/card/skeleton";
import { JoinedToast } from "@/components/sharing/joined-toast";
import { MentionInviteToast } from "@/components/card/mention-invite-toast";
import { Flags } from "./flags";
import { PromoHost } from "@/components/account/promo-host";

export default function AppLayout({ children, list }: { children: React.ReactNode; list: React.ReactNode }) {
  // The frame reads the URL to know whether a todo is open, which is only known at request time.
  return (
    <Suspense>
      <AppFrame
        list={
          <Suspense fallback={<BoardSkeleton />}>
            {list}
          </Suspense>
        }
      >
        {children}
      </AppFrame>
      <JoinedToast />
      <MentionInviteToast />
      <PromoHost />
      <Suspense>
        <Flags />
      </Suspense>
    </Suspense>
  );
}
