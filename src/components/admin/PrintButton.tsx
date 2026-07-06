"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="focus-ring inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-bold"
      style={{ background: "var(--ink)", color: "var(--paper)" }}
    >
      <Printer size={15} /> 印刷 / PDFで保存
    </button>
  );
}
