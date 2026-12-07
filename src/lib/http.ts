import { NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function jsonError(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<{ data: T } | { error: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { error: jsonError(400, 'INVALID_JSON', 'Request body must be valid JSON.') };
  }

  try {
    const data = schema.parse(raw);
    return { data };
  } catch (err) {
    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      const path = firstIssue?.path.join('.') || 'body';
      return {
        error: jsonError(
          400,
          'VALIDATION_ERROR',
          firstIssue ? `${path}: ${firstIssue.message}` : 'Invalid request payload.',
        ),
      };
    }
    return { error: jsonError(400, 'VALIDATION_ERROR', 'Invalid request payload.') };
  }
}
