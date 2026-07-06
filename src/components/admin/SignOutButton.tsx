"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createSupabaseBrowser } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => {
        setBusy(true);
        await createSupabaseBrowser().auth.signOut();
        router.push("/admin/login");
        router.refresh();
      }}
      disabled={busy}
      className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
    >
      <LogOut size={13} /> ログアウト
    </button>
  );
}
