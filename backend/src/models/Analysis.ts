import { Schema, model } from 'mongoose';
import type { AnalysisRecord } from '../types/analysis';

const analysisSchema = new Schema<{ projectId: string; record: AnalysisRecord }>(
  {
    projectId: { type: String, required: true, unique: true },
    record: { type: Schema.Types.Mixed, required: true },
  },
  { collection: 'analyses', minimize: false }
);

export const Analysis = model('Analysis', analysisSchema);
