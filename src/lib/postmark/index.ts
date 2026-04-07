import "server-only";

import { Message, ServerClient, TemplatedMessage } from "postmark";

const DEFAULT_MESSAGE_STREAM = "outbound";

let clientSingleton: ServerClient | null = null;

function getToken(): string {
  const token = process.env.POSTMARK_SERVER_TOKEN?.trim();
  if (!token) {
    throw new Error("POSTMARK_SERVER_TOKEN is not set");
  }
  return token;
}

/** Lazily constructed; safe to call from any server route or server action. */
export function getPostmarkServerClient(): ServerClient {
  if (!clientSingleton) {
    clientSingleton = new ServerClient(getToken());
  }
  return clientSingleton;
}

export function isPostmarkConfigured(): boolean {
  return Boolean(process.env.POSTMARK_SERVER_TOKEN?.trim());
}

function defaultFrom(override?: string): string {
  const from = (override ?? process.env.POSTMARK_FROM_EMAIL)?.trim();
  if (!from) {
    throw new Error("From address is required: set POSTMARK_FROM_EMAIL or pass from in the request");
  }
  return from;
}

function resolveMessageStream(override?: string): string {
  return (override ?? process.env.POSTMARK_MESSAGE_STREAM)?.trim() || DEFAULT_MESSAGE_STREAM;
}

export type SendTransactionalEmailInput = {
  to: string;
  subject: string;
  /** Plain text body (recommended even when sending HTML). */
  textBody: string;
  htmlBody?: string;
  from?: string;
  replyTo?: string;
  cc?: string;
  bcc?: string;
  tag?: string;
  /** Defaults to POSTMARK_MESSAGE_STREAM or `"outbound"` (transactional stream in Postmark). */
  messageStream?: string;
  metadata?: Record<string, string>;
};

/**
 * Send a single transactional message via Postmark.
 * Use only from Server Actions, Route Handlers, or other server-only code.
 *
 * @see https://postmarkapp.com/developer/api/email-api
 */
export async function sendTransactionalEmail(input: SendTransactionalEmailInput) {
  const from = defaultFrom(input.from);
  const stream = resolveMessageStream(input.messageStream);

  const msg = new Message(
    from,
    input.subject,
    input.htmlBody,
    input.textBody,
    input.to,
    input.cc,
    input.bcc,
    input.replyTo,
    input.tag
  );
  msg.MessageStream = stream;
  if (input.metadata) {
    msg.Metadata = input.metadata;
  }

  return getPostmarkServerClient().sendEmail(msg);
}

export type SendTemplatedEmailInput = {
  to: string;
  templateModel: object;
  templateId?: number;
  templateAlias?: string;
  from?: string;
  replyTo?: string;
  cc?: string;
  bcc?: string;
  tag?: string;
  messageStream?: string;
  metadata?: Record<string, string>;
};

/**
 * Send using a Postmark template (by numeric id or alias).
 */
export async function sendTemplatedEmail(input: SendTemplatedEmailInput) {
  const idOrAlias = input.templateAlias ?? input.templateId;
  if (idOrAlias === undefined || idOrAlias === "") {
    throw new Error("sendTemplatedEmail requires templateAlias or templateId");
  }

  const from = defaultFrom(input.from);
  const stream = resolveMessageStream(input.messageStream);

  const tmpl = new TemplatedMessage(from, idOrAlias, input.templateModel, input.to, input.cc, input.bcc, input.replyTo, input.tag);
  tmpl.MessageStream = stream;
  if (input.metadata) {
    tmpl.Metadata = input.metadata;
  }

  return getPostmarkServerClient().sendEmailWithTemplate(tmpl);
}
