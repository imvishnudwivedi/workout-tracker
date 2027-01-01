import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcrypt";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User, Workout } from "./models.js";
import * as validate from "./validate.js";

const { HttpError } = validate;
const clientDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
const sessionSeconds = 3 * 24 * 60 * 60;

export function createApp({ jwtSecret, secureCookies = false, loginAttempts = 20 }) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters long.");

  const app = express();
  app.use(helmet());
  app.use(express.json({ limit: "10kb" }));

  // Scripts on the page cannot read an httpOnly cookie, and sameSite=strict
  // keeps other sites from sending it.
  const cookie = { httpOnly: true, sameSite: "strict", secure: secureCookies, path: "/" };

  function startSession(res, user) {
    const token = jwt.sign({ sub: user.id }, jwtSecret, { algorithm: "HS256", expiresIn: sessionSeconds });
    res.cookie("session", token, { ...cookie, maxAge: sessionSeconds * 1000 });
    res.json({ email: user.email });
  }

  async function requireUser(req, res, next) {
    const token = req.headers.cookie?.match(/(?:^|;\s*)session=([^;]+)/)?.[1];
    let payload;
    try {
      payload = jwt.verify(token ?? "", jwtSecret, { algorithms: ["HS256"] });
    } catch {
      throw new HttpError(401, "Log in to continue.");
    }
    req.user = await User.findById(payload.sub);
    if (!req.user) throw new HttpError(401, "Log in to continue.");
    next();
  }

  const limitLogins = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again in 15 minutes." },
  });

  app.post("/api/user/signup", limitLogins, async (req, res) => {
    const { email, password } = validate.newAccount(req.body);
    try {
      const user = await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
      startSession(res.status(201), user);
    } catch (err) {
      // The unique index decides, so two signups at the same moment cannot both win.
      if (err.code === 11000) throw new HttpError(409, "That email already has an account.");
      throw err;
    }
  });

  app.post("/api/user/login", limitLogins, async (req, res) => {
    const { email, password } = validate.credentials(req.body);
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, "Wrong email or password.");
    }
    startSession(res, user);
  });

  app.post("/api/user/logout", (req, res) => {
    res.clearCookie("session", cookie).status(204).end();
  });

  app.get("/api/user/me", requireUser, (req, res) => {
    res.json({ email: req.user.email });
  });

  const workouts = express.Router();
  workouts.use(requireUser);
  workouts.param("id", (req, res, next, id) => {
    next(mongoose.isObjectIdOrHexString(id) ? undefined : new HttpError(404, "No such workout."));
  });

  // Every lookup by id also filters on the owner. Someone else's workout
  // gets the same 404 as one that does not exist.
  const owned = (req) => ({ _id: req.params.id, userId: req.user.id });
  const found = (doc) => {
    if (!doc) throw new HttpError(404, "No such workout.");
    return doc;
  };

  workouts.get("/", async (req, res) => {
    res.json(await Workout.find({ userId: req.user.id }).sort({ createdAt: -1 }));
  });
  workouts.post("/", async (req, res) => {
    res.status(201).json(await Workout.create({ ...validate.workout(req.body), userId: req.user.id }));
  });
  workouts.get("/:id", async (req, res) => {
    res.json(found(await Workout.findOne(owned(req))));
  });
  workouts.put("/:id", async (req, res) => {
    const changes = validate.workout(req.body);
    res.json(found(await Workout.findOneAndUpdate(owned(req), changes, { returnDocument: "after" })));
  });
  workouts.delete("/:id", async (req, res) => {
    found(await Workout.findOneAndDelete(owned(req)));
    res.status(204).end();
  });
  app.use("/api/workouts", workouts);

  app.use("/api", () => {
    throw new HttpError(404, "Not found.");
  });
  app.use(express.static(clientDir));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error: status >= 500 ? "Something went wrong. Try again." : err.message,
      ...(err.fields && { fields: err.fields }),
    });
  });

  return app;
}
