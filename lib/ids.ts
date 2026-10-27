import { randomBytes, randomUUID } from "crypto";

export function newId(): string {
  return randomUUID();
}

export function newToken(): string {
  return randomBytes(18).toString("base64url");
}
