import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../lib/firebase";
import type { ConfirmMode } from "../../lib/onlineBooking";

// Shapes returned by functions/src/onlineBooking.ts.
export interface OpenPage {
  open: true;
  name: string;
  logoDataUrl: string;
  primaryColor: string;
  phone: string;
  address: string;
  timeZone: string;
  confirmMode: ConfirmMode;
  days: { date: number; slots: number[] }[];
}
export type PageData = OpenPage | { open: false };

export interface BookingView {
  clinicId: string;
  clinicName: string;
  clinicPhone: string;
  logoDataUrl: string;
  primaryColor: string;
  timeZone: string;
  start: number;
  end: number;
  status:
    | "requested"
    | "booked"
    | "arrived"
    | "done"
    | "cancelled"
    | "declined"
    | "no-show"
    | "expired";
  canCancel: boolean;
}

async function call<T>(name: string, data: object): Promise<T> {
  return (await httpsCallable(functions, name)(data)).data as T;
}

export function reasonOf(e: unknown): string {
  return (e as { details?: { reason?: string } } | null)?.details?.reason ?? "";
}
const codeOf = (e: unknown) => (e as { code?: string } | null)?.code ?? "";

export function useBookingPage(clinicId: string) {
  return useQuery({
    queryKey: ["publicBooking", clinicId],
    queryFn: () => call<PageData>("getBookingPage", { clinicId }),
    staleTime: 0,
  });
}

export function useBookOnline() {
  return useMutation({
    mutationFn: (v: {
      clinicId: string;
      start: number;
      name: string;
      phone: string;
      note: string;
      captcha: string;
    }) => call<{ token: string }>("bookOnline", v),
  });
}

export function useOnlineBookingView(token: string) {
  return useQuery({
    queryKey: ["publicBookingView", token],
    queryFn: () => call<BookingView>("getOnlineBooking", { token }),
    staleTime: 0,
    retry: (n, e) => codeOf(e) !== "functions/not-found" && n < 1,
    // The clinic may answer while the patient is looking.
    refetchInterval: (q) =>
      q.state.data?.status === "requested" ? 30_000 : false,
  });
}
export const isNotFound = (e: unknown) => codeOf(e) === "functions/not-found";

export function useCancelOnline(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call<BookingView>("cancelOnlineBooking", { token }),
    onSuccess: (v) => qc.setQueryData(["publicBookingView", token], v),
    onError: () =>
      qc.invalidateQueries({ queryKey: ["publicBookingView", token] }),
  });
}
