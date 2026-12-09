export const GOLF_BOOKING_STATUSES = [
  { value: "confirmed", label: "Confirmed" },
  { value: "on-course", label: "On course" },
  { value: "completed", label: "Completed" },
] as const;

export type GolfDashboardBookingStatus = (typeof GOLF_BOOKING_STATUSES)[number]["value"];

export interface GolfDashboardBooking {
  id: string;
  date: string;
  memberName: string;
  memberEmail: string;
  startTime: string;
  endTime: string;
  holes: 9 | 18;
  players: number;
  bay: number;
  status: GolfDashboardBookingStatus;
}

export function sampleGolfDashboardBookings(date: string): GolfDashboardBooking[] {
  return [
    {
      id: "sample-1",
      date,
      memberName: "Patrick Gagnon",
      memberEmail: "patrick@example.test",
      startTime: "08:00",
      endTime: "10:00",
      holes: 9,
      players: 4,
      bay: 1,
      status: "completed",
    },
    {
      id: "sample-2",
      date,
      memberName: "Amalia Erickson",
      memberEmail: "amalia@example.test",
      startTime: "13:00",
      endTime: "15:00",
      holes: 9,
      players: 3,
      bay: 1,
      status: "on-course",
    },
    {
      id: "sample-3",
      date,
      memberName: "Sonia Riggerson",
      memberEmail: "sonia@example.test",
      startTime: "15:00",
      endTime: "17:00",
      holes: 9,
      players: 2,
      bay: 1,
      status: "confirmed",
    },
    {
      id: "sample-4",
      date,
      memberName: "Antonio Benson",
      memberEmail: "antonio@example.test",
      startTime: "17:00",
      endTime: "19:00",
      holes: 9,
      players: 2,
      bay: 1,
      status: "confirmed",
    },
    {
      id: "sample-5",
      date,
      memberName: "Alexander Makovich",
      memberEmail: "alexander@example.test",
      startTime: "19:00",
      endTime: "23:00",
      holes: 18,
      players: 3,
      bay: 1,
      status: "confirmed",
    },
  ];
}
