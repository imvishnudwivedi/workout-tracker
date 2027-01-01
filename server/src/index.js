import mongoose from "mongoose";
import { createApp } from "./app.js";
import { User } from "./models.js";

const { MONGODB_URI, JWT_SECRET, PORT = 3000, NODE_ENV } = process.env;
if (!MONGODB_URI) throw new Error("MONGODB_URI is missing. Copy server/.env.example to server/.env.");

const app = createApp({ jwtSecret: JWT_SECRET, secureCookies: NODE_ENV === "production" });
await mongoose.connect(MONGODB_URI);
await User.init();
app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
