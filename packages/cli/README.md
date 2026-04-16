# @evolutese/cli

Official CLI for the Evolutese platform. Scaffold new projects, run the dev server, validate agent definitions, and diagnose your environment.

## Installation

```bash
npm install -g @evolutese/cli
```

## Commands

### `evolutese init`

Scaffold a new full-stack Evolutese project with a backend and a React frontend:

```bash
evolutese init
```

Prompts you to choose a project name, LLM provider, and blueprint. Generates:
- `backend/` — Express server with the Evolutese SDK wired up
- `frontend/` — Vite + React app with `@evolutese/react`
- `.env` with your API keys

### `evolutese dev`

Start the development runtime:

```bash
evolutese dev
```

### `evolutese validate`

Validate all agent definition files in your project:

```bash
evolutese validate
```

### `evolutese doctor`

Check that your environment is correctly configured (env vars, dependencies, agent catalog):

```bash
evolutese doctor
```

## License

MIT
