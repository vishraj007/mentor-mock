import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET as string;
const JWT_EXPIRY = "7d";

if (!JWT_SECRET && process.env.NODE_ENV !== "test") {
  // Fail loud at boot rather than silently signing tokens with `undefined`
  console.warn("[auth] JWT_SECRET is not set. Set it in .env before deploying.");
}

export interface AuthTokenPayload {
  userId: string;
  email: string;
}

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10);
}

export function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export function signToken(payload: AuthTokenPayload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRY });
}

export function verifyToken(token: string): AuthTokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthTokenPayload;
  } catch {
    return null;
  }
}

/**
 * Pulls and verifies the JWT from the Authorization: Bearer header.
 * Use at the top of every protected API route.
 */
export function getAuthUser(req: NextRequest): AuthTokenPayload | null {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length);
  return verifyToken(token);
}
