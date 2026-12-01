# CareNow — ICU workload and handover coordination

CareNow is a web app that helps ICU nurses and supervisors keep track of workload, help requests, tasks and shift handovers during a busy, understaffed shift.

**Live demo:** https://singhadrika24-boop.github.io/CareNow/

> **Prototype.** All patients, staff and results are synthetic. CareNow supports coordination only; it does not diagnose, treat or make clinical decisions.

![Landing page](docs/screenshots/landing.png)

## Repository layout

| Folder | What it holds | Status |
|---|---|---|
| [`frontend/`](frontend/) | React + TypeScript + Vite web app | Done |
| [`backend/`](backend/) | API server (auth, data) | To be built, see [backend/README.md](backend/README.md) |
| `docs/screenshots/` | Images used in this README | — |

## Sign-in

There are two separate sign-in forms: one for nurses and one for supervisors.

### Nurse sign-in

A nurse enters **email**, **password**, **Hospital ID** (hexadecimal, for example `4F2A9C`) and the **daily access code** that the supervisor shares each day. Nurses can also continue with Google, but they still need the Hospital ID and daily code.

![Nurse sign-in](docs/screenshots/nurse-login.png)

### Supervisor sign-in (admin access)

A supervisor signs in with **work email** and **password**, or with Google Workspace. Supervisors can reassign patients, approve changes and close the shift.

![Supervisor sign-in](docs/screenshots/supervisor-login.png)

After signing in, the supervisor sees **Today's Nurse Access Code** to share with the nurses on shift. The same code is shown on the supervisor's Command center.

![Today's nurse access code](docs/screenshots/supervisor-access-code.png)

**Demo:** the email and password are pre-filled and any values work. Today's nurse access code is `A1B2C3`.

## Main screens

**Supervisor:** Command center (3D ward and 2D floor plan), Workload, Assignments, Help requests, Tasks, Handover, Shift transition, Shift simulator, Audit log.

![Supervisor command center](docs/screenshots/supervisor-command-center.png)

**Nurse:** My patients, My tasks, Ask for help, My handover.

![Nurse home](docs/screenshots/nurse-home.png)

## Run the project

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
```

Production build:

```bash
npm run build
npm run preview    # http://localhost:4180
```

Checks:

```bash
npm run typecheck
npm run lint
npm test
```

**Routes:** `/` landing · `/login` · `/supervisor/*` · `/nurse/*`. Use **Reset demo data** in the sidebar to start over.

## Connecting the backend

The frontend talks to authentication through a single file: [`frontend/src/services/auth.ts`](frontend/src/services/auth.ts). Right now it returns mock data. Sign-in resolves to:

```ts
{ role: 'nurse' | 'supervisor', token: string }
```

To connect a real server, replace the mock functions in that file with API calls. The pages and routing do not need to change. The expected endpoints are listed in [backend/README.md](backend/README.md).

Patient, staff and task data currently come from `frontend/src/data/seed.ts` and are kept in the browser (`localStorage`).

## Tech stack

React 19, TypeScript, Vite, React Router, Zustand, Three.js (React Three Fiber), Recharts, Lucide icons, Vitest.

## Contributing

`main` is protected: **you cannot push to it directly.** All work goes through the `dev` branch and a pull request.

1. Get the latest `dev` before you start:

   ```bash
   git checkout dev
   git pull origin dev
   ```

2. Make your changes, commit and push to `dev`:

   ```bash
   git add .
   git commit -m "feat: add nurse break status"
   git push origin dev
   ```

3. Open a pull request from `dev` into `main`.

### Pull request title

The PR title must start with a type, then a colon and a short description. Otherwise the **Validate PR title** check fails and the PR cannot be merged.

| Type | Use it for | Example |
|---|---|---|
| `feat` | A new feature | `feat: add nurse break status` |
| `fix` | A bug fix | `fix(login): show error for wrong daily code` |
| `docs` | README or other docs | `docs: update screenshots` |
| `style` | Formatting or CSS only | `style: align login buttons` |
| `refactor` | Code change with no new behaviour | `refactor: split workload engine` |
| `perf` | Faster or lighter code | `perf: lazy-load 3D ward` |
| `test` | Tests | `test: add assignment rule tests` |
| `build` / `ci` | Build setup or GitHub Actions | `ci: cache npm in deploy` |
| `chore` | Other maintenance | `chore: update dependencies` |
| `revert` | Undo an earlier change | `revert: remove break status` |

A scope in brackets is optional: `fix(login): ...`.

### Changelog

[CHANGELOG.md](CHANGELOG.md) is updated automatically. When a PR into `main` is opened, a line with its title and number is added under today's date and its type. It reaches `main` when the PR is merged. If the PR is closed without merging, the line is removed. Do not edit the PR lines by hand.

After a PR's changelog line is added, run `git pull origin dev` before your next commit.

### Before you open a PR

```bash
cd frontend
npm run typecheck
npm run lint
npm test
```
