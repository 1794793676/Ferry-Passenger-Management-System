export const orderStatuses = ["PENDING", "PAID", "CHECKED_IN", "REFUNDED", "CANCELLED", "COMPLETED", "INCOMPLETE_TRAVEL"] as const;

export interface TravelRecord {
  id?: number;
  routeName?: string;
  originPort?: string;
  destinationPort?: string;
  departureAt?: string;
  arrivalAt?: string;
  vesselName?: string;
  sailingNo?: string;
  orderNo?: string;
  ticketNo?: string;
  status?: string;
  travelStatus?: string;
  createdAt?: string;
  paidAt?: string;
  checkedAt?: string;
  totalAmount?: number | string;
  fare?: number | string;
  passengerName?: string;
  seatNo?: string;
  tickets?: TravelRecord[];
}

export function statusTone(status?: string) {
  switch (status) {
    case "PAID":
    case "CHECKED_IN":
    case "COMPLETED": return "success";
    case "PENDING":
    case "INCOMPLETE_TRAVEL": return "warning";
    case "CANCELLED":
    case "REFUNDED":
    case "EXCHANGED":
    case "EXPIRED": return "unavailable";
    default: return "info";
  }
}

export function maskPhone(value: string) {
  return value.length > 7 ? value.slice(0, 3) + "****" + value.slice(-4) : "****";
}
