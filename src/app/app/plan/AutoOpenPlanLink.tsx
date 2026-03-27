"use client";

import { useEffect } from "react";

export function AutoOpenPlanLink({ resultId }: { resultId: string }) {
  useEffect(() => {
    const selector = `[data-plan-result-id="${CSS.escape(resultId)}"]`;
    const target = document.querySelector<HTMLAnchorElement>(selector);
    if (!target) return;
    target.click();
  }, [resultId]);

  return null;
}
