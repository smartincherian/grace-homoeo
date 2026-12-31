import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Appointment, ClosedStatus } from "../../lib/appointments";
import type { BookingFormValues } from "./bookingSchema";
import {
  acceptRequest,
  bookAppointment,
  closeAppointment,
  listDayHistory,
  listPatientChoices,
  markArrived,
} from "./bookingsRepo";

export function useDayHistory(clinicId: string, dayStart: number) {
  return useQuery({
    queryKey: ["appointments", "history", clinicId, dayStart],
    queryFn: () => listDayHistory(clinicId, dayStart),
    enabled: !!clinicId,
    refetchInterval: 60_000,
  });
}

export function usePatientChoices() {
  return useQuery({
    queryKey: ["bookings", "patientChoices"],
    queryFn: listPatientChoices,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["appointments"] });
}

export function useBookAppointment() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (v: {
      slot: { start: number; end: number };
      values: BookingFormValues;
      by: string;
      tz: string;
    }) => bookAppointment(v.slot, v.values, v.by, v.tz),
    // Also refresh on failure so a "slot just taken" day view shows the winner.
    onSettled: done,
  });
}

export function useCloseAppointment() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (v: {
      appointment: Appointment;
      status: ClosedStatus;
      by: string;
    }) => closeAppointment(v.appointment, v.status, v.by),
    // Also refresh on failure so a row cancelled elsewhere doesn't stay stale.
    onSettled: done,
  });
}

export function useAcceptRequest() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (a: Appointment) => acceptRequest(a),
    // Also refresh on failure so a request cancelled meanwhile goes away.
    onSettled: done,
  });
}

export function useMarkArrived() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => markArrived(id),
    // Also refresh on failure so a row cancelled elsewhere doesn't stay stale.
    onSettled: done,
  });
}
