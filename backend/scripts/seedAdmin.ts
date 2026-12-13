import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { UserModel } from "../src/models/User.ts";
import { AuthService } from "../src/services/authService.ts";

const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD to seed an administrator");

try {
  await connectDatabase();
  const created = await new AuthService().seedAdmin(ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME ?? "EventSphere Admin");
  const admin = await UserModel.findOne({ email: ADMIN_EMAIL.trim().toLowerCase() }).select("_id role").lean();
  if (!admin || admin.role !== "ADMIN") throw new Error("Configured administrator role could not be verified");
  console.log(created ? "Administrator account created or promoted; role verified" : "Administrator account already configured; role verified");
} finally {
  await disconnectDatabase();
}
