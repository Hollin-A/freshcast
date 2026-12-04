import { HttpResponse } from "msw";
import type * as z from "zod";
import { PROBLEM_TYPE_BASE, type ProblemCode, type ProblemDetails } from "@freshcast/shared";

// The API's errors (ADR-023), built the same way as apps/api's
// ApiException. Handlers for switched domains answer with these; Legacy
// handlers keep fail() from ./envelope. A success is the resource as-is,
// through HttpResponse.json().

export function problem(
  status: number,
  code: ProblemCode,
  detail: string,
  errors?: Record<string, string[]>,
) {
  const words = code.toLowerCase().replaceAll("_", " ");
  const body: ProblemDetails = {
    type: PROBLEM_TYPE_BASE + code.toLowerCase().replaceAll("_", "-"),
    title: words.charAt(0).toUpperCase() + words.slice(1),
    status,
    detail,
    code,
    ...(errors && { errors }),
  };
  return HttpResponse.json(body, {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

/** The API's 400 for a body that fails its schema, with messages by field. */
export function invalidBody(error: z.ZodError) {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "body";
    (errors[key] ??= []).push(issue.message);
  }
  return problem(400, "VALIDATION_ERROR", "Invalid request body", errors);
}
