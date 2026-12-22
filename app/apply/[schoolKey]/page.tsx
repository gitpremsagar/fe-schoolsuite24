"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { publicApi } from "@/lib/api/features";
import { errorMessage } from "@/lib/api/subscription";

export default function ApplyPage() {
  const params = useParams<{ schoolKey: string }>();
  const key = decodeURIComponent(String(params.schoolKey ?? ""));
  const [school, setSchool] = useState<{ name: string; city: string | null; logoUrl: string | null } | null>(null);
  const [levels, setLevels] = useState<string[]>([]);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const set = (k: string, v: string) => setForm((cur) => ({ ...cur, [k]: v }));

  useEffect(() => {
    let active = true;
    publicApi
      .school(key)
      .then((res) => {
        if (!active) return;
        setSchool(res.school);
        setLevels(res.classLevels);
      })
      .catch((err) => active && setLoadError(errorMessage(err, "This admission form is not available.")));
    return () => {
      active = false;
    };
  }, [key]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.guardianPhone?.trim() && !form.guardianEmail?.trim()) {
      setError("Please provide a phone number or an email so the school can contact you.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await publicApi.apply(key, form);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, "Could not submit the form. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-start justify-center bg-muted/30 p-4 md:items-center">
      <Card className="w-full max-w-2xl">
        {loadError ? (
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {loadError}
          </CardContent>
        ) : !school ? (
          <CardContent className="py-10 text-center text-sm text-muted-foreground">Loading...</CardContent>
        ) : done ? (
          <CardContent className="space-y-2 py-10 text-center">
            <p className="text-xl font-semibold">Thank you!</p>
            <p className="text-sm text-muted-foreground">
              Your application has been sent to {school.name}. The school will contact you soon.
            </p>
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <div className="flex items-center gap-3">
                {school.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={school.logoUrl} alt="" className="h-12 w-12 rounded-md object-contain" />
                ) : null}
                <div>
                  <CardTitle>Admission enquiry · {school.name}</CardTitle>
                  <CardDescription>
                    {school.city ? `${school.city} · ` : ""}Fill in the details and the school will get
                    in touch.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
                <div className="space-y-1">
                  <Label htmlFor="ap-name">Student name *</Label>
                  <Input id="ap-name" required value={form.studentName ?? ""} onChange={(e) => set("studentName", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-class">Applying for class</Label>
                  <NativeSelect id="ap-class" value={form.appliedClassLevel ?? ""} onChange={(e) => set("appliedClassLevel", e.target.value)}>
                    <option value="">Select</option>
                    {levels.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-dob">Date of birth</Label>
                  <Input id="ap-dob" type="date" value={form.dateOfBirth ?? ""} onChange={(e) => set("dateOfBirth", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-gender">Gender</Label>
                  <NativeSelect id="ap-gender" value={form.gender ?? ""} onChange={(e) => set("gender", e.target.value)}>
                    <option value="">Select</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-father">Father&apos;s name</Label>
                  <Input id="ap-father" value={form.fatherName ?? ""} onChange={(e) => set("fatherName", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-mother">Mother&apos;s name</Label>
                  <Input id="ap-mother" value={form.motherName ?? ""} onChange={(e) => set("motherName", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-phone">Phone number *</Label>
                  <Input id="ap-phone" type="tel" value={form.guardianPhone ?? ""} onChange={(e) => set("guardianPhone", e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ap-email">Email</Label>
                  <Input id="ap-email" type="email" value={form.guardianEmail ?? ""} onChange={(e) => set("guardianEmail", e.target.value)} />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label htmlFor="ap-prev">Previous school (if any)</Label>
                  <Input id="ap-prev" value={form.previousSchool ?? ""} onChange={(e) => set("previousSchool", e.target.value)} />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label htmlFor="ap-address">Address</Label>
                  <Textarea id="ap-address" rows={2} value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label htmlFor="ap-notes">Anything else?</Label>
                  <Textarea id="ap-notes" rows={2} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
                </div>
                {/* Honeypot: real users never see or fill this. */}
                <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>
                    Website
                    <input
                      tabIndex={-1}
                      autoComplete="off"
                      value={form.website ?? ""}
                      onChange={(e) => set("website", e.target.value)}
                    />
                  </label>
                </div>
                {error ? <p className="text-sm text-destructive md:col-span-2">{error}</p> : null}
                <p className="text-xs text-muted-foreground md:col-span-2">
                  By submitting you agree that the school may contact you about this application.
                </p>
                <div className="md:col-span-2">
                  <Button className="w-full md:w-auto" disabled={submitting}>
                    {submitting ? "Submitting..." : "Submit application"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
