import { COLLECTIONS, type Doc } from "./db";

const ID = /^[\w.~:@+-]{1,200}$/;
export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const validKey = (c: unknown, id: unknown) =>
  typeof c === "string" && (COLLECTIONS as readonly string[]).includes(c) && typeof id === "string" && ID.test(id);

export const validDoc = (d: unknown): d is Doc =>
  isObject(d) && validKey(d.c, d.id) && isObject(d.data) && JSON.stringify(d.data).length < 256_000;
