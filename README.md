# Lifestack Web

React web companion app for the Lifestack mobile app, built with Expo Router and React Native Web on Expo SDK 57.

## Run Locally

```bash
npm install
npm run dev
```

The dev server starts the browser build with `expo start --web`.

## Build

```bash
npm run build
```

The static web export is written to `dist/`.

## Environment

Create `.env.local` with the public Supabase values used by the companion app:

```bash
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

## Notes

- Local web tasks are stored in `localStorage` through `src/features/tasks/task-repository.web.ts`.
- Native SQLite task storage remains in `src/features/tasks/task-repository.ts` for shared code compatibility.
- Supabase auth uses browser storage on web and AsyncStorage on native.
