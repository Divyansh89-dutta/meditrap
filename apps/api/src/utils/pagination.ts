import type { Model, PopulateOptions, RootFilterQuery, SortOrder, Types } from "mongoose";

export interface Paged<T> {
  success: true;
  data: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export type Lean<T> = T & { _id: Types.ObjectId };

interface PageOpts {
  page: number;
  limit: number;
  sort?: Record<string, SortOrder>;
  select?: string;
  populate?: PopulateOptions | PopulateOptions[];
}

/** Runs find + count in parallel and returns the standard list envelope. */
export async function paged<T>(model: Model<T>, filter: RootFilterQuery<T>, o: PageOpts): Promise<Paged<Lean<T>>> {
  let q = model.find(filter).sort(o.sort ?? { createdAt: -1 }).skip((o.page - 1) * o.limit).limit(o.limit);
  if (o.select) q = q.select(o.select);
  if (o.populate) q = q.populate(o.populate);
  const [data, total] = await Promise.all([q.lean(), model.countDocuments(filter)]);
  return { success: true, data: data as unknown as Lean<T>[], page: o.page, limit: o.limit, total, pages: Math.max(1, Math.ceil(total / o.limit)) };
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const containsRx = (s: string) => new RegExp(escapeRegex(s), "i");
