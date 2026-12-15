// No "Sick": an absence's type is visible to the whole team, and "this person is ill"
// is health data under GDPR Article 9. Illness is recorded as Other, which says someone
// is away without saying why. Mirrors the API's AbsenceType.
export type AbsenceType = "Vacation" | "Other" | "PartOfDay";

/** The three types, in the order the legend shows them. */
export const ABSENCE_TYPES: readonly AbsenceType[] = ["Vacation", "PartOfDay", "Other"];

/** The words the UI writes for a type. The identifier is what the API and the code use,
 * and "PartOfDay" is not something to show a reader. */
export const ABSENCE_TYPE_LABEL: Record<AbsenceType, string> = {
  Vacation: "Vacation",
  PartOfDay: "Part of the day",
  Other: "Other",
};

/** The class that fills a calendar run or a swatch in a type's color (styles/index.css,
 * where `absence-hatch` beside it marks part of a day). A lookup, and never a name put
 * together at run time, so searching for a class finds every place that draws it. */
export const ABSENCE_FILL_CLASS: Record<AbsenceType, string> = {
  Vacation: "absence-vacation",
  PartOfDay: "absence-part-of-day",
  Other: "absence-other",
};

export interface AbsenceDto {
  id: number;
  personId: number;
  startDate: string; // yyyy-MM-dd
  endDate: string;
  type: AbsenceType;
  /** Only ever the viewer's own: the API leaves it null on everyone else's absences. */
  note: string | null;
  createdAt: string;
  startTime: string | null; // "HH:mm:ss", set only when type === "PartOfDay"
  endTime: string | null;
}

export interface AbsencesResponse {
  absences: AbsenceDto[];
}

export interface CreateAbsenceRequest {
  startDate: string;
  endDate: string;
  type: AbsenceType;
  note?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}
