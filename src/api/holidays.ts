import { apiRequest } from "./client";
import type { Holiday } from "./types";

// Every company holiday, from the backend's holidays table (one row per date).
export const getHolidays = (token: string) => apiRequest<Holiday[]>("/holidays", { token });
