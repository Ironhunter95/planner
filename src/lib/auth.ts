import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "planner_session";
const DAYS = 90;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return s;
}

const sign = (value: string) => createHmac("sha256", secret()).update(value).digest("hex");
const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export function passwordMatches(input: string) {
  const expected = process.env.APP_PASSWORD;
  if (!expected || expected.length < 12) throw new Error("APP_PASSWORD must be at least 12 characters");
  return same(input, expected);
}

export async function startSession() {
  const expires = Date.now() + DAYS * 864e5;
  (await cookies()).set(COOKIE, `${expires}.${sign(String(expires))}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function signedIn() {
  const raw = (await cookies()).get(COOKIE)?.value ?? "";
  const [expires, mac] = raw.split(".");
  if (!expires || !mac || !(Number(expires) > Date.now())) return false;
  return same(mac, sign(expires));
}
