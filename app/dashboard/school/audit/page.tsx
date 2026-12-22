"use client";

import { useState } from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { adminToolsApi } from "@/lib/api/features";
import { useLoad } from "@/lib/use-load";

const ROLES = ["ADMIN" as const];
const PAGE_SIZE = 50;

export default function AuditLogPage() {
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const { data, error, loading } = useLoad(
    () =>
      adminToolsApi.audit({
        entity: entity || undefined,
        action: action || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    [entity, action, from, to, page],
  );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <DashboardShell allowedRoles={ROLES}>
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Audit log</h1>
          <p className="text-sm text-muted-foreground">
            Who changed what, and when. Useful for resolving disputes about fees, marks and records.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44 space-y-1">
            <Label htmlFor="au-entity">Record type</Label>
            <NativeSelect
              id="au-entity"
              value={entity}
              onChange={(e) => reset(setEntity)(e.target.value)}
            >
              <option value="">All</option>
              {(data?.entities ?? []).map((e) => (
                <option key={e}>{e}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="w-40 space-y-1">
            <Label htmlFor="au-action">Action</Label>
            <NativeSelect
              id="au-action"
              value={action}
              onChange={(e) => reset(setAction)(e.target.value)}
            >
              <option value="">All</option>
              <option>CREATE</option>
              <option>UPDATE</option>
              <option>DELETE</option>
              <option>EXPORT</option>
              <option>LOGIN</option>
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="au-from">From</Label>
            <Input id="au-from" type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="au-to">To</Label>
            <Input id="au-to" type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
          </div>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Who</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Record</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && !data ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Loading...
                      </TableCell>
                    </TableRow>
                  ) : null}
                  {data?.logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="text-sm">
                        {log.userName ?? "—"}
                        {log.userRole ? (
                          <span className="block text-xs text-muted-foreground">{log.userRole}</span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant={log.action === "DELETE" ? "destructive" : "secondary"}>
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{log.entity}</TableCell>
                      <TableCell className="max-w-md text-sm">{log.summary ?? ""}</TableCell>
                    </TableRow>
                  ))}
                  {data && data.logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        No activity found.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {data ? `${data.total.toLocaleString("en-IN")} entries` : ""}
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span>
              Page {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
