import validator from "validator";

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

// Every value is checked to be a plain string or number before it reaches a
// query, so a body like {"email": {"$gt": ""}} can never act as a filter.
export function credentials(body) {
  const { email, password } = body ?? {};
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    throw new HttpError(400, "Enter your email and password.");
  }
  return { email: email.trim().toLowerCase(), password };
}

export function newAccount(body) {
  const { email, password } = credentials(body);
  if (!validator.isEmail(email)) throw new HttpError(400, "Enter a valid email address.");
  if (password.length < 8) throw new HttpError(400, "Use at least 8 characters for the password.");
  // bcrypt ignores everything after 72 bytes.
  if (Buffer.byteLength(password) > 72) throw new HttpError(400, "Use a shorter password (72 characters at most).");
  return { email, password };
}

const rules = {
  title: (v) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= 100,
  load: (v) => typeof v === "number" && v >= 0 && v <= 2000,
  reps: (v) => Number.isInteger(v) && v >= 1 && v <= 1000,
};

export function workout(body) {
  const fields = Object.keys(rules).filter((key) => !rules[key](body?.[key]));
  if (fields.length) throw new HttpError(400, `Check these fields: ${fields.join(", ")}.`, fields);
  return { title: body.title.trim(), load: body.load, reps: body.reps };
}
