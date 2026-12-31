import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDoc, setDoc } from "firebase/firestore";
import { clinicDoc } from "./clinic";

/** createdBy / closedBy of what a patient does through the public link (functions/src/onlineBooking.ts). */
export const ONLINE = "online";

export type ConfirmMode = "instant" | "approve";
export interface OnlineBookingSetting {
  enabled: boolean;
  /** Null until the owner has answered the question. */
  confirmMode: ConfirmMode | null;
}

export function parseOnlineBooking(data: unknown): OnlineBookingSetting {
  const o = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const confirmMode =
    o.confirmMode === "instant" || o.confirmMode === "approve"
      ? o.confirmMode
      : null;
  return { enabled: o.enabled === true && confirmMode !== null, confirmMode };
}

export function useOnlineBooking(clinicId: string) {
  return useQuery({
    queryKey: ["onlineBooking", clinicId],
    queryFn: async () => {
      const snap = await getDoc(
        clinicDoc("settings", "onlineBooking", clinicId),
      );
      return parseOnlineBooking(snap.exists() ? snap.data() : undefined);
    },
    enabled: !!clinicId,
  });
}

export function useSaveOnlineBooking(clinicId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      enabled: boolean;
      confirmMode: ConfirmMode;
      by: string;
    }) => {
      await setDoc(clinicDoc("settings", "onlineBooking", clinicId), {
        enabled: v.enabled,
        confirmMode: v.confirmMode,
        updatedAt: Date.now(),
        updatedBy: v.by,
      });
      return { enabled: v.enabled, confirmMode: v.confirmMode };
    },
    onSuccess: (s) =>
      qc.setQueryData<OnlineBookingSetting>(["onlineBooking", clinicId], s),
  });
}

export function bookingPageUrl(clinicId: string): string {
  return `${window.location.origin}/book/${clinicId}`;
}

/** WhatsApp link with the message written; without a phone the sender picks the chat. */
export function whatsAppUrl(text: string, phone = ""): string {
  const digits = phone.replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
