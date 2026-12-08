# Replit Import and Compatibility Guide

## Current source baseline

- Project: Elevate System Hub
- Source baseline: Hatchable version 65
- Production site: https://elevate-system-hub.hatchable.site
- GitHub repository: https://github.com/christopherkaranihosea-a11y/elevates
- Production remains on Hatchable. A Replit import is a development copy until separately tested and approved.

## Important: do not assume this repository runs unchanged on Replit

The current application was written for Hatchable's serverless runtime. It uses platform-specific features, including:

- `import { db, storage } from 'hatchable'`
- Hatchable request identity, including `req.user`
- Hatchable Postgres access through `db.query` and `db.transaction`
- Hatchable object storage through `storage.put` and `storage.url`
- Hatchable file-based API handlers under `api/`
- Hatchable-managed AI features and scheduled jobs
- `hatchable.toml` for auth, database permissions, secrets, AI configuration, and cron

There is no conventional `package.json` or Node server entry point in the imported baseline. Do not treat a successful GitHub import as proof that the app is running.

## First task for the Replit Agent: audit only

Before editing code, inspect the repository and produce a compatibility report covering:

1. Runtime and start command needed for Replit.
2. Every import or call that depends on the Hatchable SDK.
3. Authentication and session handling currently supplied by Hatchable.
4. Database tables, row-level permissions, migrations, and transaction behaviour.
5. File/object storage and signed URL behaviour.
6. AI provider calls, scheduled cleanup, and external integrations.
7. Environment variables required for a separate development environment.
8. Tests needed to prove the app works without affecting production.

Do not rewrite files during this first audit. Report findings and proposed replacements first.

## Safety rules

- Do not connect Replit to the live Hatchable production database or production object storage.
- Do not copy production member records, passwords, PIN hashes, national ID records, payment records, private messages, or uploaded private files into Replit.
- Do not ask the owner to paste API keys, passwords, PINs, OTPs, M-Pesa credentials, or encryption keys into chat or source files.
- Configure development-only credentials through Replit Secrets.
- Never commit secrets, private data, database dumps, or uploaded user files.
- Do not remove or weaken authentication, authorization, ownership checks, rate limits, or payment verification.
- Do not change the live Hatchable deployment from Replit.
- Preserve the existing frontend and business rules while proposing compatibility changes.
- Use a separate development database and storage bucket. Any schema migration must be reviewed before it is applied.
- Treat Online Currency (OC) as an internal fictional platform balance, not legal tender or real money.

## Migration approach after the audit

1. Keep this repository as the shared source baseline.
2. Create a Replit development environment with isolated services.
3. Introduce explicit adapters for authentication, database, storage, AI, and scheduled jobs rather than scattering provider-specific code through business logic.
4. Port one capability at a time and test it with development-only accounts and data.
5. Verify security-sensitive flows: sign-in, PIN verification, OC transfers, company ID access, uploads, private messages, and payment callbacks.
6. Review changes and tests before merging them into the shared source branch.
7. Keep Hatchable as production until a separate migration and rollback plan is approved.

## Key principle

Import first, audit second, adapt third, test thoroughly, and only then consider a production migration. The existing Hatchable site must remain available and unchanged throughout development.
