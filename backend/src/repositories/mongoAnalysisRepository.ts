import { Analysis } from '../models/Analysis';
import type { AnalysisRecord, AnalysisRepository } from '../types/analysis';

export class MongoAnalysisRepository implements AnalysisRepository {
  async save(record: AnalysisRecord): Promise<AnalysisRecord> {
    await Analysis.replaceOne(
      { projectId: record.projectId },
      { projectId: record.projectId, record },
      { upsert: true }
    );
    return record;
  }

  async findByProjectId(projectId: string): Promise<AnalysisRecord | null> {
    const found = await Analysis.findOne({ projectId }).lean();
    return found ? found.record : null;
  }
}
