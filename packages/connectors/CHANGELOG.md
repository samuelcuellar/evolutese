# @evolutese/connectors

## 0.2.4

### Minor Changes

- Added `MongoConnector`, `InMemoryMongoConnector`, `buildMongoConnector`, and `buildMongoConnectorFromConfig`. Falls back to in-memory store when no connection string is provided — catalog blueprints work out of the box without infrastructure.

## 0.2.3

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.2

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.1

### Patch Changes

- Version bump for consistency across all packages.

## 0.2.0

### Minor Changes

- Initial open-core release. `MailConnector` extracted from `@evolutese/runtime` into a standalone package to keep the runtime lean. Supports real SMTP via nodemailer (with env-var config) and simulation mode for development.
