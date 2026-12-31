# Online booking link: design

Approved by the owner in conversation on 2026-12-31.

## Intent
Patients book a slot themselves from a link the clinic shares. Each clinic's owner decides, in answer to a plainly worded question, whether a booking is confirmed straight away or waits for the clinic.

## Goals
- Public page `/book/<clinic>`: name, logo, free times for the next 30 days; day, time, name, phone, optional note. No login.
- Status page `/book/<clinic>/b/<token>`: see the state, cancel.
- Settings -> Online booking (owner): the question below, on/off switch, Copy link, Share on WhatsApp. **Nothing is pre-selected; the switch stays disabled until a choice is made** and until clinic hours exist.
  - "When a patient books online, what should happen?"
  - "Confirm it straight away": "The time is theirs at once. You don't need to do anything."
  - "Ask me first": "You get a request. The time is held until you accept or decline."
  - Changing it later does not touch bookings already made.
- Bookings page: "Online" chip, Accept / Decline on requests (any member), a list of waiting requests across days, and a count on the Bookings nav item.
- After Accept / Decline: a dialog with a button that opens WhatsApp with the message written.

## Non-goals
SMS/email/automatic WhatsApp, payments, reminders, several doctors.

## Constraints
- The public never touches Firestore; four callables do everything. Clients see free start times only, never names, numbers or which times are taken by whom.
- At most 2 upcoming bookings per phone number per clinic; 30 online bookings per hour and 100 per day per clinic; Cloudflare Turnstile verified on the server, failing closed when the secret is missing.
- Not open (one identical answer, with no clinic details): unknown clinic, inactive clinic, trial ended, switched off, no hours.
- An unanswered request whose time has passed shows the patient "expired".

## Data
- `clinics/{c}/settings/onlineBooking`: `{enabled, confirmMode: "instant"|"approve", updatedAt, updatedBy}`; owner writes, members read.
- `appointments/{start}`: same 12 fields. New status `requested`; `createdBy: "online"`. Clients can never create `requested` or move back to it.
- `appointmentHistory`: new status `declined`. A patient's cancel has `closedBy: "online"`.
- `onlineBookings/{token}` = `{clinicId, start, createdAt}` and `onlineBookingUsage/{clinicId}`: Admin SDK only, rules deny all. No personal data in the token doc.

## Approaches
1. **Page in this app + callables (picked).** Server checks every booking; reuses slots, branding, hosting.
2. Public writes straight to Firestore. Less code, but rules cannot verify slots, limits or a bot check, and reads would expose patients.
3. An outside booking service. Would not share the clinic's slots.
