import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "nafez_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    "nafez-venture-erp-local-dev-secret-change-in-prod-2026";
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  sub: string;
  role: string;
  arm: string;
  email: string;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    role: payload.role,
    arm: payload.arm,
    email: payload.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || typeof payload.role !== "string") {
      return null;
    }
    return {
      sub: payload.sub,
      role: payload.role,
      arm: typeof payload.arm === "string" ? payload.arm : "SHARED",
      email: typeof payload.email === "string" ? payload.email : "",
    };
  } catch {
    return null;
  }
}
