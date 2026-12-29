import mongoose from 'mongoose';

export async function connectDatabase(uri = process.env.MONGODB_URI?.trim()): Promise<void> {
  if (!uri) {
    throw new Error('MONGODB_URI is missing. Add it to backend/.env');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
}
