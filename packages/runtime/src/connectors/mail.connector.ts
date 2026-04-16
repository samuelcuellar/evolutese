import { logger, type Connector, type ConnectorExecutionContext } from "../shared/index";

export interface MailActionParams {
  to: string;
  subject: string;
  body: string;
  from?: string;
}

export class MailConnector implements Connector<MailActionParams> {
  async execute(params: MailActionParams, context?: ConnectorExecutionContext): Promise<Record<string, unknown>> {
    const { to, subject, body, from } = params;
    if (!to) {
      throw new Error("Mail connector requires a 'to' address");
    }
    logger.info("[MailConnector] Simulating email dispatch", {
      to,
      subject,
      agent: context?.agent,
      action: context?.action,
    });

    return {
      status: "sent",
      to,
      subject,
      body,
      from: from ?? "no-reply@evolutese.local",
      metadata: context,
    };
  }
}

const mailConnector = new MailConnector();
export default mailConnector;
