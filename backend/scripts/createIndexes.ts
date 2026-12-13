import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import * as models from "../src/models/index.ts";

try {
  await connectDatabase();
  let total = 0;
  for (const model of Object.values(models)) {
    try {
      await model.createCollection();
    } catch (error) {
      if ((error as { code?: number }).code !== 48) throw error;
    }
    await model.createIndexes();
    const indexes = await model.listIndexes();
    total += indexes.length;
    console.log(`${model.collection.collectionName}: ${indexes.length} indexes`);
  }
  console.log(`Verified ${total} MongoDB indexes across ${Object.keys(models).length} models`);
} finally {
  await disconnectDatabase();
}