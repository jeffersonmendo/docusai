# DocusAI

AI-first document workspace: upload PDFs/images, process documents with OCR, store them in Supabase, and chat with related document citations.

## Supabase setup

This project is designed to connect to a hosted Supabase project through the Supabase CLI project ref. Do not hardcode secrets in source code.

1. Copy environment template:

```bash
cp .env.example .env.local
```

2. Fill:

```env
SUPABASE_PROJECT_REF=your-project-ref
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SECRET_KEY=your-secret-key
OPENAI_API_KEY=your-openai-key
```

3. Link local repo to the hosted Supabase project:

```bash
pnpm supabase:link
```

4. Push schema/RLS/RPC/storage bucket migration:

```bash
pnpm supabase:db:push
```

5. Generate database types after the remote schema is applied:

```bash
pnpm supabase:types
```

## App auth flow

- `/register` creates a Supabase Auth user and bootstraps the first organization.
- `/login` signs in an existing user.
- `/`, `/library`, and `/settings` require an authenticated Supabase session.
- Document APIs require Supabase session + active organization membership.

## Verification

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm build
```
