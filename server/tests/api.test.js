import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { User, Workout } from "../src/models.js";

const jwtSecret = "test-secret-that-is-long-enough-to-pass";
const squat = { title: "Squat", load: 80, reps: 5 };
let db, server, base;

const listen = (app) => new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
const url = (s) => `http://127.0.0.1:${s.address().port}`;

before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await User.init();
  server = await listen(createApp({ jwtSecret, loginAttempts: 1000 }));
  base = url(server);
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
beforeEach(() => Promise.all([User.deleteMany(), Workout.deleteMany()]));

async function call(method, path, { body, cookie, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...((body || raw) && { "Content-Type": "application/json" }), ...(cookie && { Cookie: cookie }) },
    body: raw ?? (body && JSON.stringify(body)),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null, setCookie: res.headers.get("set-cookie") };
}
async function signup(email) {
  const res = await call("POST", "/api/user/signup", { body: { email, password: "correct horse" } });
  assert.equal(res.status, 201);
  return res.setCookie.split(";")[0];
}

test("signup stores a hash and sets a cookie that scripts cannot read", async () => {
  const res = await call("POST", "/api/user/signup", { body: { email: "A@Example.com", password: "correct horse" } });
  assert.deepEqual(res.data, { email: "a@example.com" });
  assert.match(res.setCookie, /HttpOnly/);
  assert.match(res.setCookie, /SameSite=Strict/);
  const user = await User.findOne();
  assert.match(user.passwordHash, /^\$2b\$12\$/);
});

test("signup refuses bad input and a second account with the same email", async () => {
  const bad = [{}, { email: "nope", password: "correct horse" }, { email: "a@example.com", password: "short" }, { email: "a@example.com", password: "x".repeat(73) }];
  for (const body of bad) assert.equal((await call("POST", "/api/user/signup", { body })).status, 400);
  await signup("a@example.com");
  const again = await call("POST", "/api/user/signup", { body: { email: "A@example.com", password: "correct horse" } });
  assert.equal(again.status, 409);
});

test("login gives the same answer for an unknown email and a wrong password", async () => {
  await signup("a@example.com");
  const wrong = await call("POST", "/api/user/login", { body: { email: "a@example.com", password: "wrong horse" } });
  const unknown = await call("POST", "/api/user/login", { body: { email: "b@example.com", password: "wrong horse" } });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong, unknown);
  assert.equal((await call("POST", "/api/user/login", { body: { email: "a@example.com", password: "correct horse" } })).status, 200);
});

test("login refuses query operators in place of text", async () => {
  await signup("a@example.com");
  const res = await call("POST", "/api/user/login", { body: { email: { $gt: "" }, password: "correct horse" } });
  assert.equal(res.status, 400);
});

test("workouts need a valid session", async () => {
  assert.equal((await call("GET", "/api/workouts")).status, 401);
  assert.equal((await call("GET", "/api/workouts", { cookie: "session=forged" })).status, 401);
  const cookie = await signup("a@example.com");
  await User.deleteMany();
  assert.equal((await call("GET", "/api/workouts", { cookie })).status, 401);
});

test("a user can add, read, change and delete a workout", async () => {
  const cookie = await signup("a@example.com");
  const made = await call("POST", "/api/workouts", { cookie, body: squat });
  assert.equal(made.status, 201);
  const path = `/api/workouts/${made.data._id}`;
  assert.equal((await call("GET", path, { cookie })).data.title, "Squat");
  assert.equal((await call("PUT", path, { cookie, body: { ...squat, load: 85 } })).data.load, 85);
  assert.equal((await call("GET", "/api/workouts", { cookie })).data.length, 1);
  assert.equal((await call("DELETE", path, { cookie })).status, 204);
  assert.equal((await call("GET", path, { cookie })).status, 404);
});

test("a user cannot see, change or delete someone else's workout", async () => {
  const owner = await signup("a@example.com");
  const other = await signup("b@example.com");
  const { data } = await call("POST", "/api/workouts", { cookie: owner, body: squat });
  const path = `/api/workouts/${data._id}`;
  assert.deepEqual((await call("GET", "/api/workouts", { cookie: other })).data, []);
  assert.equal((await call("GET", path, { cookie: other })).status, 404);
  assert.equal((await call("PUT", path, { cookie: other, body: { ...squat, load: 1 } })).status, 404);
  assert.equal((await call("DELETE", path, { cookie: other })).status, 404);
  assert.equal((await call("GET", path, { cookie: owner })).data.load, 80);
});

test("the owner of a workout cannot be set from the request", async () => {
  const cookie = await signup("a@example.com");
  const someoneElse = new mongoose.Types.ObjectId().toString();
  const { data } = await call("POST", "/api/workouts", { cookie, body: { ...squat, userId: someoneElse } });
  await call("PUT", `/api/workouts/${data._id}`, { cookie, body: { ...squat, userId: someoneElse } });
  const saved = await Workout.findById(data._id);
  assert.notEqual(saved.userId.toString(), someoneElse);
});

test("invalid workouts are refused and the bad fields are named", async () => {
  const cookie = await signup("a@example.com");
  const res = await call("POST", "/api/workouts", { cookie, body: { title: " ", load: -1, reps: 2.5 } });
  assert.equal(res.status, 400);
  assert.deepEqual(res.data.fields, ["title", "load", "reps"]);
  assert.equal((await call("GET", "/api/workouts/not-an-id", { cookie })).status, 404);
  assert.equal((await call("POST", "/api/workouts", { cookie, raw: "{broken" })).status, 400);
});

test("repeated login attempts are blocked", async () => {
  const strict = await listen(createApp({ jwtSecret, loginAttempts: 2 }));
  const attempt = () => fetch(`${url(strict)}/api/user/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "a@example.com", password: "guess" }),
  }).then((res) => res.status);
  try {
    assert.deepEqual([await attempt(), await attempt(), await attempt()], [401, 401, 429]);
  } finally {
    strict.close();
  }
});

test("the app will not start with a short secret", () => {
  assert.throws(() => createApp({ jwtSecret: "short" }), /JWT_SECRET/);
});
