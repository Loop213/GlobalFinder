import fs from 'fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ensureSystemRoles } from '../src/services/authService';
import { registerAllQueueHandlers } from '../src/workers/jobHandlers';

let mongoServer: MongoMemoryServer | null = null;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const systemBinary = fs.existsSync('/opt/homebrew/bin/mongod')
    ? '/opt/homebrew/bin/mongod'
    : undefined;

  mongoServer = await MongoMemoryServer.create({
    ...(systemBinary ? { binary: { systemBinary } } : {}),
  });

  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  await ensureSystemRoles();
  registerAllQueueHandlers();
});

afterEach(async () => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
