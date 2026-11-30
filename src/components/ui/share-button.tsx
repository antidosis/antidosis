"use client";

import { useState } from "react";

import { Check, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface ShareButtonProps {
  url: string;
  title?: string;
  text?: string;
  label?: string;
}

/**
 * Share affordance consistent with the dashboard business-card share: the
 * native share sheet where available (mobile), clipboard copy as fallback.
 */
export function ShareButton({ url, title, text, label = "Share" }: ShareButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  async function share() {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast("Link copied to clipboard", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast("Couldn't share — copy the link instead", "error");
    }
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={share}
      aria-label={label}
      className="min-h-[40px] text-ash hover:text-gold sm:min-h-0 sm:h-8 sm:px-2"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 mr-1.5 text-ok" />
      ) : (
        <Share2 className="h-3.5 w-3.5 mr-1.5" />
      )}
      {copied ? "Copied" : label}
    </Button>
  );
}
