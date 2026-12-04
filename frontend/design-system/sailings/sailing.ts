export interface Sailing {
  id: number;
  routeName?: string;
  originPort?: string;
  destinationPort?: string;
  departureAt?: string;
  arrivalAt?: string;
  vesselName?: string;
  fare?: number | string;
  availableSeats?: number;
  status?: string;
}

export function sailingDateTime(value?: string) {
  return value?.replace("T", " ").slice(0, 16) ?? "";
}

function sailingTimestamp(value: string) {
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}+08:00`);
}

export function sailingDuration(departure?: string, arrival?: string) {
  if (!departure || !arrival) return "";
  const minutes = Math.round((sailingTimestamp(arrival) - sailingTimestamp(departure)) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return "";
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} 小时${remainder ? ` ${remainder} 分钟` : ""}` : `${minutes} 分钟`;
}
