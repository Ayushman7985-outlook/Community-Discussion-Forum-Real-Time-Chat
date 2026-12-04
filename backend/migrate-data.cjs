require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { PrismaClient: SQLiteClient } = require("./sqlite-client");

const neon = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DIRECT_URL
    }
  }
});
const sqlite = new SQLiteClient();

async function copy(model, name) {
  const rows = await sqlite[model].findMany();
  if (rows.length) {
    await neon[model].createMany({
      data: rows.map(row => ({ ...row, ...(model === "Comment" ? { parentId: null } : {}) })),
      skipDuplicates: true
    });
  }
  console.log(`${name}: ${rows.length} records`);
  return rows;
}

async function main() {
  const users = await copy("user", "Users");
  const categories = await copy("category", "Categories");
  const tags = await copy("tag", "Tags");
  const posts = await copy("post", "Posts");
  const postTags = await copy("postTag", "Post tags");
  const comments = await copy("comment", "Comments");
  const votes = await copy("vote", "Votes");
  const bookmarks = await copy("bookmark", "Bookmarks");
  const rooms = await copy("room", "Rooms");
  const memberships = await copy("roomMember", "Room memberships");
  const messages = await copy("message", "Messages");
  const notifications = await copy("notification", "Notifications");
  const flags = await copy("flag", "Flags");

  // Restore comment reply relationships after all comments exist.
  for (const comment of comments) {
    if (comment.parentId) {
      await neon.comment.updateMany({
        where: { id: comment.id },
        data: { parentId: comment.parentId }
      });
    }
  }

  console.log("\nMigration completed successfully!");
}

main()
  .catch(error => {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sqlite.$disconnect();
    await neon.$disconnect();
  });