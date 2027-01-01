import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
});

const workoutSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    load: { type: Number, required: true },
    reps: { type: Number, required: true },
  },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);
export const Workout = mongoose.model("Workout", workoutSchema);
