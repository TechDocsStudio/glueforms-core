export type DatePolicy = "any" | "today" | "tomorrow";
export interface FormController {
  refresh(): void;
  dispose(): void;
}
export declare function init(root: Document | Element): FormController;

export type BookingInterval = [string, string];
export interface BookingRules {
  version: 1;
  timeZone: string;
  durationMinutes: number;
  stepMinutes: number;
  leadTimeMinutes: number;
  horizonDays: number;
  weekly: Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", BookingInterval[]>;
  exceptions: Record<string, BookingInterval[]>;
  minDate?: string;
  maxDate?: string;
}
export declare function parseRules(value: string | unknown): BookingRules;
