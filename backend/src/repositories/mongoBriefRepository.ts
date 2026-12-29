import { Brief } from '../models/Brief';
import type { BriefRecord, BriefRepository } from '../types/brief';

export class MongoBriefRepository implements BriefRepository {
  async save(record: BriefRecord): Promise<BriefRecord> {
    await Brief.replaceOne(
      { projectId: record.projectId },
      { id: record.id, projectId: record.projectId, record },
      { upsert: true }
    );
    return record;
  }

  async findByProjectId(projectId: string): Promise<BriefRecord | null> {
    const found = await Brief.findOne({ projectId }).lean();
    return found ? found.record : null;
  }

  async findById(id: string): Promise<BriefRecord | null> {
    const found = await Brief.findOne({ id }).lean();
    return found ? found.record : null;
  }

  async deleteByProjectId(projectId: string): Promise<void> {
    await Brief.deleteOne({ projectId });
  }
}
