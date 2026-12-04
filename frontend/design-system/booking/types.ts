export interface CabinSeat {
  id: number;
  seatNo: string;
  status: string;
}

export interface BookingPassenger {
  seatId: number;
  seatNo: string;
  passengerName?: string;
  identityNo?: string;
  mobile?: string;
}
