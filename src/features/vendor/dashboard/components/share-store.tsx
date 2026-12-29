"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Share2 } from "@/components/icons";
import { Button } from "@/design-system";

/**
 * Shares the public page of the store: the sharing sheet of the phone where
 * there is one, else its link is copied.
 */
export function ShareStoreButton({ url, name }: { url: string; name: string }) {
  const t = useTranslations("vendor.dashboard.quiet");

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch (error) {
        // Closed without sharing: nothing to say, nothing to copy.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed", { url }));
    }
  };

  return (
    <Button variant="primary" icon={Share2} onClick={() => void share()} className="max-sm:w-full">
      {t("action")}
    </Button>
  );
}
