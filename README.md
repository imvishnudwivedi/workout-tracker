# Workout tracker

Log your lifts, edit them, and see your best load for each exercise. Each person sees only their own workouts.

Built with MongoDB, Express 5, React 19 and Node.js.

![The workout log on a laptop](docs/screenshot.png)

## Background

This began as a practice app that I built while following the Net Ninja MERN tutorial. I then reviewed it the way I would review a pull request, and rewrote it to fix what I found.

| Problem in the first version | Now |
|---|---|
| Any logged-in user could read, change or delete someone else's workout if they had its id | Every lookup also filters on the owner, and answers 404 otherwise |
| The login token was kept in `localStorage`, where any script on the page could read it | The session is an `httpOnly`, `SameSite=Strict` cookie |
| Login said whether the email or the password was wrong | Both give the same answer |
| Passwords could be guessed without limit | 20 login or signup attempts per address every 15 minutes |
| Request bodies went to the database unchecked | Types and ranges are checked first, which also blocks query operators such as `$gt` |
| No tests | API tests against a real MongoDB, run on every push |

## Run it

You need Node.js 22 or later and MongoDB.

```sh
npm install
cp server/.env.example server/.env   # then fill in JWT_SECRET
npm run dev:server                   # http://localhost:3000
npm run dev:client                   # in a second terminal: http://localhost:5173
```

To run it as one app, use `npm run build` and then `npm start`. The server also serves the built client. With `NODE_ENV=production` the session cookie is sent only over HTTPS.

## Test it

```sh
npm test
```

The tests start their own temporary MongoDB, so they never touch your data. The first run downloads it.

## API

All routes take and return JSON. The workout routes need a session.

| Route | What it does |
|---|---|
| `POST /api/user/signup` | Create an account and log in |
| `POST /api/user/login` | Log in |
| `POST /api/user/logout` | Log out |
| `GET /api/user/me` | The logged-in user |
| `GET /api/workouts` | Your workouts, newest first |
| `POST /api/workouts` | Add a workout: `title`, `load` in kg, `reps` |
| `GET`, `PUT`, `DELETE /api/workouts/:id` | Read, replace or delete one of yours |

## Not done yet

- Resetting a forgotten password
- Logging out ends the session in that browser only. A copied token stays valid until it expires after 3 days.
- Behind a reverse proxy, set Express `trust proxy` so the login limit counts visitors and not the proxy.
