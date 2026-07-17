import { syncIndexer } from "./indexer";
import { prisma } from "./prisma";

try {
  await syncIndexer();
} finally {
  await prisma.$disconnect();
}
