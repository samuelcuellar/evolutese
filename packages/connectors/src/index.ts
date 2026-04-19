export { MongoConnector, InMemoryMongoConnector, buildMongoConnector, buildMongoConnectorFromConfig } from "./MongoConnector.js";

import * as nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { logger, type Connector, type ConnectorExecutionContext } from "@evolutese/runtime";

export interface MailConnectorConfig {
  host: string;
  port?: number;
  secure?: boolean;
  auth?: {
    user: string;
    pass: string;
  };
  from?: string;
}

export interface MailActionParams {
  to: string | string[];
  subject: string;
  body: string;
  html?: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
}

function joinAddresses(value: string | string[]): string {
  return Array.isArray(value) ? value.join(", ") : value;
}

export class MailConnector implements Connector<MailActionParams> {
  private transporter: Transporter | null = null;
  private defaultFrom: string;

  constructor(config?: MailConnectorConfig) {
    const resolved = config ?? MailConnector.configFromEnv();
    this.defaultFrom = resolved?.from ?? process.env.SMTP_FROM ?? "no-reply@evolutese.local";

    if (resolved) {
      try {
        this.transporter = nodemailer.createTransport({
          host: resolved.host,
          port: resolved.port ?? 587,
          secure: resolved.secure ?? false,
          auth: resolved.auth,
        });
      } catch (e) {
        throw new Error(`Failed to initialize nodemailer transport. Is nodemailer installed? Error: ${String(e)}`);
      }
    }
  }

  private static configFromEnv(): MailConnectorConfig | null {
    const host = process.env.SMTP_HOST;
    if (!host) return null;
    return {
      host,
      port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
        : undefined,
      from: process.env.SMTP_FROM,
    };
  }

  async execute(
    params: MailActionParams,
    context?: ConnectorExecutionContext
  ): Promise<Record<string, unknown>> {
    const { to, subject, body, html, cc, bcc } = params;
    if (!to) throw new Error("Mail connector requires a 'to' address");

    const from = params.from ?? this.defaultFrom;

    if (!this.transporter) {
      logger.warn(
        "[MailConnector] No SMTP config found — running in simulation mode. Set SMTP_HOST to enable real delivery.",
        { to, subject, agent: context?.agent, action: context?.action }
      );
      return { status: "simulated", to, subject, from };
    }

    logger.info("[MailConnector] Sending email", {
      to,
      subject,
      agent: context?.agent,
      action: context?.action,
    });

    const info = await this.transporter.sendMail({
      from,
      to: joinAddresses(to),
      cc: cc ? joinAddresses(cc) : undefined,
      bcc: bcc ? joinAddresses(bcc) : undefined,
      subject,
      text: body,
      html: html ?? body,
    });

    logger.info("[MailConnector] Email sent", { messageId: info.messageId, to });

    return { status: "sent", messageId: info.messageId, to, subject, from };
  }

  async test(_config?: Record<string, unknown>): Promise<{ success: boolean; message?: string }> {
    if (!this.transporter) {
      return {
        success: false,
        message: "No SMTP configuration. Set SMTP_HOST (and optionally SMTP_PORT, SMTP_USER, SMTP_PASS).",
      };
    }
    try {
      await this.transporter.verify();
      return { success: true, message: "SMTP connection verified" };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, message: `SMTP verification failed: ${message}` };
    }
  }
}
