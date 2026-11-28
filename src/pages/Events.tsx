import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarDays,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EVENT_STATUSES,
  REGISTRATION_STATUSES,
  createPlatformEvent,
  deletePlatformEvent,
  fetchEventRegistrations,
  fetchPlatformEvents,
  setRegistrationStatus,
  updatePlatformEvent,
  type EventInput,
  type PlatformEvent,
  type RegistrationStatus,
} from "@/lib/platform-events";

const empty: EventInput = {
  title: "",
  format: "",
  audience: "",
  description: "",
  startsAt: "",
  venue: "",
  dateNote: "",
  capacity: 0,
  status: "Draft",
};

const statusClass = (s: string) =>
  s === "Open for registration"
    ? "bg-emerald-100 text-emerald-800"
    : s === "Draft"
      ? "bg-slate-100 text-slate-700"
      : s === "Completed"
        ? "bg-violet-100 text-violet-800"
        : "bg-amber-100 text-amber-800";

const dateLabel = (e: PlatformEvent) =>
  e.startsAt
    ? new Date(e.startsAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : e.dateNote || "Date to be announced";

export default function Events() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["platform-events"],
    queryFn: fetchPlatformEvents,
  });
  const events = data?.events ?? [];

  const [editing, setEditing] = useState<PlatformEvent | "new" | null>(null);
  const [form, setForm] = useState<EventInput>(empty);
  const [viewing, setViewing] = useState<{ id: string; title: string } | null>(
    null,
  );

  const openEditor = (e: PlatformEvent | "new") => {
    setEditing(e);
    setForm(
      e === "new"
        ? empty
        : {
            title: e.title,
            format: e.format,
            audience: e.audience,
            description: e.description,
            startsAt: e.startsAt ? e.startsAt.slice(0, 10) : "",
            venue: e.venue,
            dateNote: e.dateNote,
            capacity: e.capacity,
            status: e.status,
          },
    );
  };

  const saveMut = useMutation({
    mutationFn: () =>
      editing === "new"
        ? createPlatformEvent(form)
        : updatePlatformEvent((editing as PlatformEvent)._id, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-events"] });
      toast.success("Event saved");
      setEditing(null);
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message || "Could not save the event"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deletePlatformEvent(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-events"] });
      toast.success("Event deleted");
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.message || "Could not delete"),
  });

  const { data: regs = [], isLoading: regsLoading } = useQuery({
    queryKey: ["platform-event-registrations", viewing?.id],
    queryFn: () => fetchEventRegistrations(viewing!.id),
    enabled: !!viewing,
  });

  const statusMut = useMutation({
    mutationFn: (v: { id: string; status: RegistrationStatus }) =>
      setRegistrationStatus(v.id, v.status),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["platform-event-registrations"] }),
    onError: (err: any) =>
      toast.error(err?.response?.data?.message || "Could not update"),
  });

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Events</h1>
          <p className="text-sm text-muted-foreground">
            Lexora Africa's own events. Events set to "Open for registration"
            appear on the website's Events page with a registration form;
            everyone who registers lands here.
          </p>
        </div>
        <Button onClick={() => openEditor("new")}>
          <Plus className="mr-2 h-4 w-4" /> New event
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">All events</CardTitle>
          <CardDescription>
            {events.length} event{events.length === 1 ? "" : "s"} ·{" "}
            {data?.generalInterest ?? 0} general-interest registration
            {(data?.generalInterest ?? 0) === 1 ? "" : "s"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>When</TableHead>
                  <TableHead>Venue</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Registrations</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((e) => (
                  <TableRow key={e._id}>
                    <TableCell>
                      <p className="font-medium">{e.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.format || "—"}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">{dateLabel(e)}</TableCell>
                    <TableCell className="text-sm">{e.venue || "—"}</TableCell>
                    <TableCell>
                      <Badge className={statusClass(e.status)}>
                        {e.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {e.registrations}
                      {e.capacity ? ` / ${e.capacity}` : ""}
                    </TableCell>
                    <TableCell className="space-x-1 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setViewing({ id: e._id, title: e.title })
                        }
                      >
                        <Users className="mr-1 h-4 w-4" /> Registrations
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openEditor(e)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete "${e.title}"? Registrations are kept as general-interest entries.`,
                            )
                          )
                            deleteMut.mutate(e._id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!events.length && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      <CalendarDays className="mx-auto mb-2 h-6 w-6" />
                      No events yet. Create one and set it to "Open for
                      registration" to publish it on the website.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
          <Button
            variant="link"
            className="mt-2 px-0"
            onClick={() =>
              setViewing({ id: "general", title: "General interest" })
            }
          >
            View general-interest registrations
          </Button>
        </CardContent>
      </Card>

      {/* Create / edit */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing === "new" ? "New event" : "Edit event"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>Title</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Format</Label>
                <Input
                  placeholder="In-person executive forum"
                  value={form.format}
                  onChange={(e) => setForm({ ...form, format: e.target.value })}
                />
              </div>
              <div>
                <Label>Audience</Label>
                <Input
                  placeholder="Founders, directors, investors"
                  value={form.audience}
                  onChange={(e) =>
                    setForm({ ...form, audience: e.target.value })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Description</Label>
              <Textarea
                rows={4}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Date</Label>
                <Input
                  type="date"
                  value={form.startsAt}
                  onChange={(e) =>
                    setForm({ ...form, startsAt: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Date note (if no fixed date)</Label>
                <Input
                  placeholder="Q1 2027"
                  value={form.dateNote}
                  onChange={(e) =>
                    setForm({ ...form, dateNote: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Venue</Label>
                <Input
                  placeholder="Kigali, Rwanda · Online"
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                />
              </div>
              <div>
                <Label>Capacity (0 = no limit)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.capacity}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      capacity: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(v) =>
                  setForm({ ...form, status: v as EventInput["status"] })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                Draft is hidden from the website. "Open for registration" shows
                the form; "Registration closed" shows the event without it.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              disabled={!form.title.trim() || saveMut.isPending}
              onClick={() => saveMut.mutate()}
            >
              {saveMut.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registrations */}
      <Sheet open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>{viewing?.title} — registrations</SheetTitle>
            <SheetDescription>
              {regs.length} registration{regs.length === 1 ? "" : "s"}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            {regsLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Organisation</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {regs.map((r) => (
                    <TableRow key={r._id}>
                      <TableCell className="text-sm">
                        <p className="font-medium">
                          {r.firstName} {r.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {r.attendeeType || "—"}
                          {r.guests > 1 ? ` · +${r.guests - 1} guest(s)` : ""}
                        </p>
                        {viewing?.id === "general" && (
                          <p className="text-xs text-muted-foreground">
                            {r.eventTitle}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        <a
                          className="text-primary underline-offset-2 hover:underline"
                          href={`mailto:${r.email}`}
                        >
                          {r.email}
                        </a>
                        <p className="text-xs text-muted-foreground">
                          {r.phone || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.company || "—"}
                        <p className="text-xs text-muted-foreground">
                          {[r.jobTitle, r.country]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                        {r.message && (
                          <p className="mt-1 text-xs italic text-muted-foreground">
                            “{r.message}”
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={r.status}
                          onValueChange={(v) =>
                            statusMut.mutate({
                              id: r._id,
                              status: v as RegistrationStatus,
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {REGISTRATION_STATUSES.map((s) => (
                              <SelectItem key={s} value={s}>
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!regs.length && (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="py-8 text-center text-sm text-muted-foreground"
                      >
                        No registrations yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
