"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { attendanceApi } from "@/lib/api/school";
import { errorMessage } from "@/lib/api/subscription";

const PREFIX = "schoolsuite-staff-id:";

type Row = Record<string, unknown>;

function str(v: unknown): string {
  return v == null ? "" : String(v);
}
function obj(v: unknown): Row {
  return v && typeof v === "object" ? (v as Row) : {};
}
function formatTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function readIdCardToken(scanned: string): string | null {
  const value = scanned.trim();
  if (!value) return null;
  if (value.startsWith(PREFIX)) {
    const secret = value.slice(PREFIX.length).trim();
    return secret ? value : null;
  }
  if (value.includes("://") || value.includes("token=") || /\s/.test(value)) {
    return null;
  }
  return value;
}

type ScanResult = {
  action: "PUNCH_IN" | "PUNCH_OUT";
  name: string;
  employeeCode: string;
  punchInAt: string | null;
  punchOutAt: string | null;
};

export function IdCardScanner() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const busyRef = useRef(false);

  const [scanning, setScanning] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const scanAgain = useCallback(() => {
    setResult(null);
    setError("");
    setCameraError("");
    setScanning(true);
  }, []);

  const submit = useCallback(async (token: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setScanning(false);
    setSubmitting(true);
    setError("");
    try {
      const data = await attendanceApi.idCardPunch(token);
      const attendance = obj(data.attendance);
      const staff = obj(data.staff);
      setResult({
        action: data.action,
        name: str(staff.name) || "Staff",
        employeeCode: str(staff.employeeCode),
        punchInAt: str(attendance.punchInAt) || null,
        punchOutAt: str(attendance.punchOutAt) || null,
      });
    } catch (err) {
      setResult(null);
      setError(errorMessage(err, "Could not record this ID card punch"));
    } finally {
      setSubmitting(false);
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!scanning) {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function start() {
      setCameraError("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("This browser cannot open the camera.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const canvas = canvasRef.current ?? document.createElement("canvas");
        canvasRef.current = canvas;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        const tick = () => {
          if (cancelled || busyRef.current || !videoRef.current || !ctx) return;
          const frame = videoRef.current;
          if (frame.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            const width = frame.videoWidth;
            const height = frame.videoHeight;
            if (width && height) {
              canvas.width = width;
              canvas.height = height;
              ctx.drawImage(frame, 0, 0, width, height);
              const image = ctx.getImageData(0, 0, width, height);
              const code = jsQR(image.data, width, height, {
                inversionAttempts: "attemptBoth",
              });
              if (code?.data) {
                const token = readIdCardToken(code.data);
                if (!token) {
                  setScanning(false);
                  setResult(null);
                  setError(
                    code.data.includes("qr-punch") ||
                      code.data.includes("mobileteacher://")
                      ? "That is the school wall QR. Scan a staff ID card instead."
                      : "That QR code is not a staff ID card.",
                  );
                  return;
                }
                void submit(token);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCameraError(
            "Allow camera access so you can scan staff ID cards.",
          );
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [scanning, stopCamera, submit]);

  return (
    <div className="space-y-4">
      {scanning ? (
        <Card>
          <CardHeader>
            <CardTitle>Scan staff ID card</CardTitle>
            <CardDescription>
              Point the camera at a staff ID-card QR. First scan of the day
              punches them in, the next scan punches them out.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {cameraError ? (
              <p className="text-sm text-destructive">{cameraError}</p>
            ) : (
              <video
                ref={videoRef}
                className="h-80 w-full rounded-xl bg-black object-cover"
                muted
                playsInline
              />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </CardContent>
        </Card>
      ) : null}

      {submitting ? (
        <p className="text-sm text-muted-foreground">Recording punch…</p>
      ) : null}

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {result.action === "PUNCH_IN" ? "Punched in" : "Punched out"}
            </CardTitle>
            <CardDescription>
              {result.name}
              {result.employeeCode ? ` · ${result.employeeCode}` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm font-medium">
              In {formatTime(result.punchInAt)} · Out {formatTime(result.punchOutAt)}
            </p>
            <Button type="button" onClick={scanAgain}>
              Scan again
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <Card>
          <CardHeader>
            <CardTitle>Scan failed</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" variant="outline" onClick={scanAgain}>
              Scan again
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
