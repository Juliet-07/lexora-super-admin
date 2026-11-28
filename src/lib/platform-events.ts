import { api } from "./api";

// API client for Lexora Africa's own events (GRC Forum, webinars,
// masterclasses): authored here, shown on the public website's Events
// page, with their registrations collected back into this app.

export const EVENT_STATUSES = [
  "Draft",
  "Open for registration",
  "Registration closed",
  "Completed",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const REGISTRATION_STATUSES = [
  "Registered",
  "Confirmed",
  "Attended",
  "Cancelled",
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export interface PlatformEvent {
  _id: string;
  title: string;
  slug: string;
  format: string;
  audience: string;
  description: string;
  startsAt: string | null;
  venue: string;
  dateNote: string;
  capacity: number;
  status: EventStatus;
  registrations: number;
}

export interface EventInput {
  title: string;
  format: string;
  audience: string;
  description: string;
  startsAt: string; // yyyy-MM-dd or ""
  venue: string;
  dateNote: string;
  capacity: number;
  status: EventStatus;
}

export interface EventRegistration {
  _id: string;
  eventTitle: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  country: string;
  attendeeType: string;
  guests: number;
  message: string;
  subscribeNewsletter: boolean;
  status: RegistrationStatus;
  createdAt: string;
}

const body = (res: any) => res.data?.data ?? res.data;

export async function fetchPlatformEvents(): Promise<{
  events: PlatformEvent[];
  generalInterest: number;
}> {
  const d = body(await api.get("/super-admin/events"));
  return {
    events: Array.isArray(d?.events) ? d.events : [],
    generalInterest: d?.generalInterest ?? 0,
  };
}

const payload = (i: EventInput) => ({
  ...i,
  startsAt: i.startsAt ? new Date(i.startsAt).toISOString() : undefined,
});

export const createPlatformEvent = async (i: EventInput) =>
  body(await api.post("/super-admin/events", payload(i)));

export const updatePlatformEvent = async (id: string, i: EventInput) =>
  body(await api.patch(`/super-admin/events/${id}`, payload(i)));

export const deletePlatformEvent = async (id: string) =>
  body(await api.delete(`/super-admin/events/${id}`));

export async function fetchEventRegistrations(
  eventId: string,
): Promise<EventRegistration[]> {
  const d = body(await api.get(`/super-admin/events/${eventId}/registrations`));
  return Array.isArray(d) ? d : [];
}

export const setRegistrationStatus = async (
  regId: string,
  status: RegistrationStatus,
) =>
  body(
    await api.patch(`/super-admin/events/registrations/${regId}/status`, {
      status,
    }),
  );
