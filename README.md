Dashboard for Harsh Hasthkala

## Local development

Start NestJS with `npm run dev` in `../server`, then run `npm run dev` here and open `http://localhost:3001`. NestJS listens on IPv4 port `5000` by default and responds to `GET /` when startup has completed.

`BACKEND_URL` configures the server-side auth client. It defaults to `http://127.0.0.1:5000` in development and is required in other environments. `NEXT_PUBLIC_API_URL` configures browser API calls, including session restoration via `/auth/me`. Set both to the NestJS address if you run it on a different port. Use the same `AUTH_ISSUER_SECRET` in both services.
