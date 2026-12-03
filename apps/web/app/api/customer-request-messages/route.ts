import { z } from 'zod';
import { DomainError } from '@corridra/domain';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { requestMessageInput, requestNotAvailable } from '@corridra/auth/customer-request-messages';
import { foundations } from '../../../lib/foundations';
import { boundedBody, deliveryError, deliveryHeaders } from '../../../lib/delivery-http';

// 4000 characters of words that JSON writes as six-byte escapes is 24 KB, plus five ids and the framing. Anything larger
// cannot be a valid message.
const MAX_BODY_BYTES = 32000;
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ADR-098. A person reads the thread of a request they sent (their own messages and questions and the team's replies),
// sends a message with files already uploaded, or asks a free question. The signed-in session decides who is acting and the
// database repeats every rule. An unknown, someone else's, revoked or malformed request all answer the same 404 with the
// same words. Until the module is installed and opened, reads answer "closed" with nothing and writes answer 503.
// The words a person wrote are never logged or echoed in an error.
const unavailable = 'Messages are not available yet';
async function services() {
  if (!customerRequestsEnabled()) throw new DomainError(unavailable, 503);
  const services = foundations();
  if (!services) throw new DomainError(unavailable, 503);
  await services.ready;
  return services;
}
function failure(error: unknown) {
  const code = (error as { code?: string }).code ?? '';
  if (['42P01', '3F000', '42883'].includes(code))
    return deliveryError(new DomainError(unavailable, 503));
  if (code === '42501') return deliveryError(new DomainError(requestNotAvailable, 404));
  if (error instanceof z.ZodError)
    return deliveryError(
      new DomainError('Check the message: it needs 1 to 4000 characters and up to 5 files', 400),
    );
  return deliveryError(error);
}
const subject = (request: Request) =>
  request.headers.get('x-corridra-customer-subject') ?? undefined;
const issuer = (request: Request) => request.headers.get('x-corridra-customer-issuer') ?? undefined;

// GET ?request=<id> answers { open, items }. Without a request id it answers the module state only:
// { open, reasonShared }, which the withdraw sheet reads to decide whether to disclose that the team reads the reason.
export async function GET(request: Request) {
  try {
    const s = await services();
    const id = new URL(request.url).searchParams.get('request');
    const result =
      id === null
        ? await s.customerRequestMessages.state(subject(request), issuer(request))
        : await s.customerRequestMessages.thread(id, subject(request), issuer(request));
    return Response.json(result, { headers: deliveryHeaders });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      throw new DomainError('JSON required', 415);
    const value = requestMessageInput.parse(
      JSON.parse((await boundedBody(request, MAX_BODY_BYTES)).toString('utf8')),
    );
    const s = await services();
    if (request.headers.get('origin') !== new URL(s.config.APP_ORIGIN).origin)
      throw new DomainError('Request origin is not allowed');
    const result = await s.customerRequestMessages.send(value, subject(request), issuer(request));
    // A closed control is the same "not available yet" as a module that is not installed.
    if ('reason' in result) throw new DomainError(unavailable, 503);
    return Response.json(result, { headers: deliveryHeaders });
  } catch (error) {
    return failure(error);
  }
}
