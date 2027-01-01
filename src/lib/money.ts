/** Rupees for display, Indian digit grouping: 123456 -> "₹1,23,456". */
export const inr = (n: number): string => `₹${n.toLocaleString("en-IN")}`;
