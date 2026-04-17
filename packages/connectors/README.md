# @evolutese/connectors

Built-in connectors for the Evolutese runtime — mail (SMTP via nodemailer), and more.

## Installation

```bash
npm install @evolutese/connectors
```

> `@evolutese/runtime` must also be installed (peer dependency).

## MailConnector

Sends transactional email via SMTP. Falls back to simulation mode when no SMTP config is found, so development works without a mail server.

```typescript
import { MailConnector } from '@evolutese/connectors';
import { bootstrapRuntime } from '@evolutese/runtime';

await bootstrapRuntime({
  connectors: {
    mail: new MailConnector({
      host:   'smtp.example.com',
      port:   587,
      secure: false,
      auth:   { user: 'user@example.com', pass: process.env.SMTP_PASS },
      from:   'no-reply@example.com',
    }),
  },
});
```

### Environment variables

Instead of passing config directly you can set env vars and call `new MailConnector()` with no arguments:

| Variable | Default |
|----------|---------|
| `SMTP_HOST` | — (required for real delivery) |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` |
| `SMTP_USER` | — |
| `SMTP_PASS` | — |
| `SMTP_FROM` | `no-reply@evolutese.local` |

### Test connectivity

```typescript
const connector = new MailConnector();
const { success, message } = await connector.test();
```

## License

MIT
