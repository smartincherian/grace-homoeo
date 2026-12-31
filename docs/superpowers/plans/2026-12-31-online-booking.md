# Online Booking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Patients book from a public link; each clinic owner chooses instant confirmation or approval.

**Architecture:** Public React routes outside `AuthGuard` call four unauthenticated callables, which use the Admin SDK. Appointments keep their shape, so the existing slot lock (doc ID = slot start) covers online bookings.

**Tech Stack:** existing (React, MUI, TanStack Query, Firebase Functions v2) + Cloudflare Turnstile. No new packages.

**Spec:** docs/superpowers/specs/2026-12-31-online-booking-design.md

## Global Constraints
- Copy, limits and field names exactly as in the spec.
- Never log phone, name, note or token.
- `book` is a reserved slug in `src/lib/clinic.ts` and `firestore.rules`.

## Review Focus
- Two patients take the same slot together: one wins, the other is told and sees fresh times.
- Phone typed as `+91 98765-43210`, `098765 43210` or `9876543210`: one number, one limit.
- Staff accept a request the patient has just cancelled and someone else re-booked: the new booking is untouched.
- The owner changes hours, or turns booking off, while a patient has the page open: refused with a clear message.
- Clinic or trial goes inactive: the page closes; an existing status link still works.

### Task 1: Server slots, phone and handlers
**Files:** create `functions/src/slots.ts`, `functions/src/onlineBooking.ts` + tests; modify `deps.ts`, `index.ts`, `handlers.ts` (cleanup), `handlers.test.ts`.
**Interfaces (produces):**
- `freeSlots(schedule: unknown, tz: string, now: number, taken: Set<number>, days?: number): {date:number; slots:{start:number;end:number}[]}[]`
- `normalizePhone(raw: unknown): string | null`
- `getBookingPage(deps, {clinicId})`, `bookOnline(deps, {clinicId,start,name,phone,note,captcha})` -> `{token,status}`, `getOnlineBooking(deps,{token})`, `cancelOnlineBooking(deps,{token})`
- `Store.queryFrom(collection, field, min)`; `tx.delete`; `Deps.newToken()`, `Deps.captchaSecret()`
- [x] Tests first (all Review Focus cases), see fail, implement, pass, commit.
- [x] Parity test in `src/lib/onlineSlots.test.ts`: server slots equal `slotsForDay` for every day of a month.

### Task 2: Rules
**Files:** `firestore.rules`, `rules-tests/firestore.rules.test.ts`.
- [x] Tests: owner writes a valid `onlineBooking`, member/invalid mode refused; member accepts a request; no client creates or returns to `requested`; decline batch works; token/usage docs denied to all incl. superadmin; `book` slug refused.
- [x] Implement, run on the emulator, commit.

### Task 3: Staff side
**Files:** `src/lib/appointments.ts`, `src/lib/onlineBooking.ts` (setting + public hooks), `src/features/settings/OnlineBookingSection.tsx`, `src/features/bookings/{bookingsRepo,useBookings,BookingsPage}`, `RequestList.tsx`, `TellPatientDialog.tsx`, `AppShell.tsx`, `TodayAppointments.tsx`, `appointmentLink.ts`.
**Interfaces:** `acceptRequest(a: Appointment): Promise<void>` (transaction; throws `RequestGoneError` unless the doc is still `requested` with the same `createdAt`); `closeAppointment` also takes `"declined"`; `useRequests(clinicId)`.
- [x] Tests, implement, pass, commit.

### Task 4: Public pages
**Files:** `src/features/publicBooking/{BookPage,BookingStatusPage,PublicShell,Turnstile}.tsx` + tests, `src/App.tsx`, `.env.example`, `.env.test`.
- [x] Tests, implement, pass, commit.

### Task 5: Verify and document
- [x] App, functions and rules tests; build; lint; end-to-end on emulators at phone size; CLAUDE.md. Do not deploy.
