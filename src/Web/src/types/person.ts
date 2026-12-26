export interface PeopleResponse {
  people: PersonDto[];
  /** Display names for every region the team occupies and the countries they sit in.
   * Sent with the people because it changes with them, unlike anything in AppConfig. */
  regionLabels: Record<string, string>;
  /** Every tag, by name. A tag exists only while somebody carries it (TAG-3), so this
   * changes with the people too. */
  tags: TagDto[];
}

/** total is the whole team, not this page - same shape as AuditEntriesResponse. `tags` is
 * every tag, as on PeopleResponse, to name the page's tags and offer them as a filter. */
export interface PeoplePageResponse {
  people: PersonDto[];
  total: number;
  tags: TagDto[];
}

export interface TagDto {
  id: number;
  name: string;
}

/** Matches the API's PersonSortColumn constants (Api/Services/PersonSortColumn.cs) -
 * vacation/other are gated server-side behind ReportsRead, since they carry the same
 * per-year numbers the stats endpoint does. */
export type PeopleSortColumn = "name" | "username" | "homeCity" | "vacation" | "other";

export interface PeoplePageQuery {
  search?: string;
  /** A region code matches its own people and anyone in a subdivision of it, same rule as
   * the home page's region filter. */
  regions?: string[];
  /** A tag's id: only the people carrying it. */
  tag?: number;
  sortBy?: PeopleSortColumn;
  descending?: boolean;
  /** Which year vacation/other are computed for. Ignored unless sortBy is one of them. */
  statsYear?: number;
}

export interface PersonDto {
  id: number;
  username: string;
  displayName: string;
  homeCity: string | null;
  /** Ascending, naming entries of the tags list the people came with. */
  tagIds: number[];
}

export interface CreatePersonRequest {
  username: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  homeCity?: string | null;
  tags?: string[];
}

export interface UpdatePersonRequest {
  displayName?: string | null;
  homeCity?: string | null;
  /** By name. Left out, the tags stay as they are; an empty list removes them all. */
  tags?: string[];
}

export interface AbsenceStatsResponse {
  year: number;
  vacationDays: number;
  otherDays: number;
}

export interface PersonAbsenceStatsDto {
  personId: number;
  year: number;
  vacationDays: number;
  otherDays: number;
}

export interface AllAbsenceStatsResponse {
  stats: PersonAbsenceStatsDto[];
}
