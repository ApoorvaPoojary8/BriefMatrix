import { Schema, model } from 'mongoose';
import type { BriefRecord } from '../types/brief';

const briefSchema = new Schema<{ id: string; projectId: string; record: BriefRecord }>(
  {
    id: { type: String, required: true, unique: true },
    projectId: { type: String, required: true, unique: true },
    record: { type: Schema.Types.Mixed, required: true },
  },
  { collection: 'briefs', minimize: false }
);

export const Brief = model('Brief', briefSchema);
