import mongoose from 'mongoose';
import { env } from './env';

function hasDatabaseName(uri: string): boolean {
  const withoutQuery = uri.split('?')[0];
  const afterScheme = withoutQuery.replace(/^mongodb(\+srv)?:\/\//, '');
  const slashIndex = afterScheme.indexOf('/');
  return slashIndex !== -1 && afterScheme.slice(slashIndex + 1).trim().length > 0;
}

export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  return mongoose.connect(uri, hasDatabaseName(uri) ? {} : { dbName: 'global_buyer_finder' });
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
