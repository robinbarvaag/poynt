"use client";

import { parseDeclineVariants } from "@/lib/on-poynt/decline-variants";
import { trpc } from "@/lib/on-poynt/trpc";
import { Button } from "@poynt/ui";
import { toast } from "@poynt/ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@poynt/ui";
import { Icon } from "@poynt/ui/icons";
import { useMemo, useState } from "react";

interface DeclineResultProps {
  result?: string;
  mode?: "result";
  toolResultId?: string;
}

export function DeclineResult({ result, toolResultId }: DeclineResultProps) {
  // Hooks først — den tidlige returen ligger under (variants.length === 0).
  const variants = useMemo(
    () => (result ? parseDeclineVariants(result) : []),
    [result]
  );

  const [activeTab, setActiveTab] = useState(variants[0]?.id || "kort");

  const copyToClipboard = async (text: string, variantId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Kopiert til utklippstavlen");

      // Save which variant was copied (low-friction tracking)
      if (
        toolResultId &&
        (variantId === "kort" ||
          variantId === "varm" ||
          variantId === "alternativ")
      ) {
        trpc.declineFeedback.saveVariantCopy.mutate({
          toolResultId,
          variant: variantId,
        });
      }
    } catch {
      toast.error("Kunne ikke kopiere teksten");
    }
  };

  if (variants.length === 0) {
    return null;
  }

  const sendAsEmail = (text: string) => {
    if (!text) return;
    const subject = encodeURIComponent("Svar på din henvendelse");
    const body = encodeURIComponent(text);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const activeVariant = variants.find((v) => v.id === activeTab) || variants[0];

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-medium">Ditt svar</h2>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="w-full">
          {variants.map((variant) => (
            <TabsTrigger key={variant.id} value={variant.id} className="flex-1">
              {variant.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {variants.map((variant) => (
          <TabsContent
            key={variant.id}
            value={variant.id}
            className="mt-4 animate-in fade-in-50 duration-200"
          >
            <div className="rounded-lg border bg-muted/30 p-5">
              <p className="whitespace-pre-wrap leading-relaxed">
                {variant.content}
              </p>
            </div>
          </TabsContent>
        ))}
      </Tabs>

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() =>
            copyToClipboard(
              activeVariant?.content || "",
              activeVariant?.id || ""
            )
          }
        >
          <Icon name="copy" className="size-4" />
          Kopier tekst
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => sendAsEmail(activeVariant?.content || "")}
        >
          <Icon name="mail" className="size-4" />
          Send som e-post
        </Button>
      </div>
    </div>
  );
}
