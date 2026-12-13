const mongoose = require("mongoose");
require("dotenv").config();

async function test() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB Connected Successfully!");

    const result = await mongoose.connection.db.admin().ping();
    console.log("Ping:", result);

  } catch (error) {
    console.error("MongoDB Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

test();