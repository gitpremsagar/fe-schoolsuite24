"use client";

import Link from "next/link";
import { Check, Circle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminToolsApi } from "@/lib/api/features";
import { useLoad } from "@/lib/use-load";

/** Setup checklist shown on the admin dashboard until every step is done. */
export function OnboardingCard() {
  const { data } = useLoad(() => adminToolsApi.onboarding(), []);
  if (!data || data.completed >= data.total) return null;
  const pct = Math.round((data.completed / data.total) * 100);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Get your school set up</CardTitle>
        <CardDescription>
          {data.completed} of {data.total} steps done. Finish these to start using School Suite fully.
        </CardDescription>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
      </CardHeader>
      <CardContent className="grid gap-2 md:grid-cols-2">
        {data.steps.map((step) => (
          <Link
            key={step.key}
            href={step.href}
            className="flex items-start gap-3 rounded-md border p-3 hover:bg-muted/50"
          >
            {step.done ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0">
              <span className={`block text-sm font-medium ${step.done ? "text-muted-foreground line-through" : ""}`}>
                {step.label}
                {step.count != null ? ` (${step.count})` : ""}
              </span>
              <span className="block text-xs text-muted-foreground">{step.description}</span>
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
