# Elevate System Hub

Source repository for the Elevate System Hub application currently hosted on Hatchable.

## Production hosting

The existing live application remains hosted at https://elevate-system-hub.hatchable.site.

## Source of truth

This repository is the shared source-code workspace for controlled development in Replit and Hatchable. Code changes should be reviewed and tested before production deployment.

## Important operational notes

- This repository contains application source code and database migration files only; it does not contain production database records, uploaded user files, or provider credentials.
- Configure secrets separately in each hosting environment. Never commit API keys, passwords, encryption keys, PINs, OTPs, or private user data.
- Hatchable remains the production host until a replacement environment is fully configured and verified.
- Shared source code does not automatically share databases, authentication users, object storage, environment secrets, or scheduled jobs.

## Technology

Static frontend files in `public/`, server routes in `api/`, SQL migrations in `migrations/`, and Hatchable configuration in `hatchable.toml`.
