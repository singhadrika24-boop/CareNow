# CareNow backend

This folder is reserved for the CareNow API server. Any language or framework can be used.

The frontend currently uses mock data from `frontend/src/services/auth.ts`. When the API is ready, that file is the only place the frontend needs to change.

## Auth endpoints the frontend expects

### `POST /api/auth/supervisor/login`

```json
{ "email": "sunita.rao@hospital.org", "password": "..." }
```

### `POST /api/auth/nurse/login`

```json
{
  "email": "asha.verma@hospital.org",
  "password": "...",
  "hospitalId": "4F2A9C",
  "dailyCode": "A1B2C3"
}
```

### Response (both)

```json
{ "role": "nurse", "token": "..." }
```

Return `401` with `{ "message": "..." }` when sign-in fails. The frontend shows the message to the user.

### `GET /api/supervisor/daily-code`

Returns today's nurse access code for the supervisor's hospital:

```json
{ "code": "A1B2C3", "expiresAt": "2026-12-01T00:00:00Z" }
```

### Google sign-in

Google replaces email and password only. Nurses must still send `hospitalId` and `dailyCode`.

## Rules to enforce on the server

- **Daily code:** generate one per hospital every 24 hours, store it on the server, and check it on every nurse sign-in. Decide whether it resets at midnight or 24 hours after it was generated.
- **Hospital ID:** must match a real hospital record; reject the sign-in if it does not.
- **Tenant scoping:** all data returned must belong to the signed-in user's hospital.

## Later

Patients, staff, tasks, help requests, handovers and the audit log are stored in the browser for now (`frontend/src/data/seed.ts`, `frontend/src/store/useCareNow.ts`). These will need API endpoints too.
