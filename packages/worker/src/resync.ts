import { resetIndexer, syncIndexer } from "./indexer";
import { prisma } from "./prisma";

try {
  await resetIndexer();
  await syncIndexer();
} finally {
  await prisma.$disconnect();
}
