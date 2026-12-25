# Pisces Shop — frontend

React 19, Vite, Tailwind CSS v4, React Router, TanStack Query. Setup is in the [main README](../README.md).

```bash
npm install
npm run dev      # http://localhost:5173, forwards /api to http://localhost:8000
npm run lint
npm test         # logic, translations and API error codes
npm run build
```

## Where things go

| Folder | What belongs there |
|---|---|
| `src/pages` | One thin file per route, loaded on demand |
| `src/features/<page>` | Parts and logic that only one page uses |
| `src/components` | Shared UI: `Modal`, `FormModal`, `Table`, `Input`, `Button`... |
| `src/lib` | Shared helpers without UI: money, days, quantities, toasts |
| `src/api` | One function per endpoint |
| `src/i18n/locales` | Every text, in `vi.js` and `en.js` |

## Conventions

- **Days** come from `lib/dates.js`, which uses the shop's timezone. `toISOString()` gives the wrong day before 7 a.m.
- **Errors:** a failed mutation shows a toast by itself. Pass `onError: noToast` when the form shows the error.
- **After a change to orders, payments or stock**, call the helpers in `lib/invalidate.js` so every screen refreshes.
- **Confirmation:** use `useConfirm()`, never `window.confirm`.
- **Texts:** add each key to both languages. `npm test` fails on missing or unused keys.
