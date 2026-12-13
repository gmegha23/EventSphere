import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { EventCategoryModel } from "../src/models/EventCategory.ts";

const categories = [
  { name: "Music", slug: "music" },
  { name: "Technology", slug: "technology" },
  { name: "Arts & Culture", slug: "arts-culture" },
  { name: "Food & Drink", slug: "food-drink" },
  { name: "Sports", slug: "sports" },
];

try {
  await connectDatabase();
  for (const category of categories) {
    await EventCategoryModel.updateOne({ slug: category.slug }, { $set: category }, { upsert: true });
  }
  console.log(`Seeded ${categories.length} development event categories`);
} finally {
  await disconnectDatabase();
}