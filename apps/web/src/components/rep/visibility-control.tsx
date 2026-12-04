"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Eye, Globe, Lock } from "lucide-react";
import type { RepVisibility } from "@sr/core";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { Button } from "@/components/ui/button";
import { VISIBILITY_LABEL } from "./format";

const OPTIONS: { value: RepVisibility; icon: React.ElementType; hint: string }[] = [
  { value: "PRIVATE", icon: Lock, hint: "Only you can see this rep." },
  { value: "SHOWCASE", icon: Eye, hint: "Signed-in recruiters and managers can review it." },
  { value: "PUBLIC", icon: Globe, hint: "Anyone with the link can watch it." },
];

/**
 * Who can see this rep (FR-5). Private by default; the owner picks Recruiters (showcase)
 * or Public link. The server re-checks ownership + scored status on every change.
 */
export function VisibilityControl({
  sessionId,
  visibility,
}: {
  sessionId: string;
  visibility: RepVisibility;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const set = useMutation(
    trpc.showcase.setVisibility.mutationOptions({
      onSuccess: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.score.getBySession.queryKey({ sessionId }) }),
          queryClient.invalidateQueries({ queryKey: trpc.rep.list.pathKey() }),
        ]),
    }),
  );

  // Show the requested value while the change is in flight.
  const current = set.isPending && set.variables ? set.variables.visibility : visibility;
  const hint = OPTIONS.find((o) => o.value === current)?.hint;

  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">Who can see this rep</div>
      <div role="radiogroup" aria-label="Rep visibility" className="inline-flex rounded-lg border p-1">
        {OPTIONS.map((o) => {
          const Icon = o.icon;
          const selected = current === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={set.isPending}
              onClick={() => !selected && set.mutate({ sessionId, visibility: o.value })}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <Icon className="size-4" />
              {VISIBILITY_LABEL[o.value]}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {set.isError && <p className="text-xs text-destructive">{set.error.message}</p>}
      {current === "PUBLIC" && <CopyLinkButton path={`/share/${sessionId}`} label="Copy share link" />}
    </div>
  );
}

/** Copies an absolute URL for an in-app path to the clipboard. */
export function CopyLinkButton({ path, label }: { path: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(`${window.location.origin}${path}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "Copied" : label}
    </Button>
  );
}
