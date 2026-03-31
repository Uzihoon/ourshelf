# OurShelf

OurShelf is an Expo + React Native app for sharing physical books with people nearby. Users can browse available books, add titles to their shelf, send borrow requests, manage lending activity, and publish meetup availability through a Supabase-backed profile.

## What It Does

- Browse books shared by other users
- Search and add books using the Google Books API
- Request to borrow available books
- Approve, reject, and track lending transactions
- Manage a profile, contact info, and meetup availability
- Explore the app in guest mode with demo data

## Stack

- Expo
- React Native
- Expo Router
- Supabase Auth + Database
- TypeScript

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Create a local env file

Create `.env.local` in the project root with:

```bash
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
GOOGLE_API_KEY=your_google_books_api_key
```

Notes:

- `.env.local` is gitignored and should not be committed.
- The app currently reads `GOOGLE_API_KEY` in client code for Google Books search.
- Supabase anon keys are intended for client apps, but your database still needs correct Row Level Security policies.

### 3. Add local Expo app config

This repository excludes `app.json` from version control. A sanitized template is provided at `app.example.json` for local app metadata such as bundle identifiers and EAS project configuration.

### 4. Start the app

```bash
npx expo start
```

You can then open the app in:

- iOS Simulator
- Android Emulator
- Expo Go
- Web

## Available Scripts

```bash
npm run start
npm run ios
npm run android
npm run web
npm run lint
```

## Backend Expectations

This app expects a Supabase project with authentication enabled and app data stored in at least these tables:

- `profiles`
- `books`
- `locations`
- `transactions`

From the current app code, those tables support flows such as:

- user profile and contact info
- book ownership and availability
- pickup/meetup location plus availability window
- borrow requests and active lending transactions

If you plan to open-source the app, make sure your Supabase policies only expose the data each client should be able to read or mutate.

## Project Structure

```text
app/                Expo Router screens
components/         Shared UI components
context/            Auth/session state
lib/                Supabase client and shared types
supabase/           Pulled schema, policies, and local CLI config
assets/             Images and fonts
```

## Main User Flows

### Explore

The Explore tab shows books shared by other users, supports local search, and lets signed-in users send borrow requests.

### Add Book

The Add Book tab searches Google Books and saves selected titles to the current user's shelf in Supabase.

### Profile

The Profile tab lets users:

- edit profile details
- set contact information
- manage availability
- view their own books
- review incoming requests
- track books they are borrowing

## Development Notes

- Guest mode uses mock book data and skips authenticated API calls.
- Session state is stored with `expo-secure-store`.
- Routing is handled with Expo Router under `app/`.

## Status

This repository contains the mobile app client plus a pulled Supabase schema snapshot under `supabase/`. You will still need your own Supabase project, local environment variables, and app config to run it end-to-end.
