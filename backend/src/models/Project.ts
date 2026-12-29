import { Schema, model } from 'mongoose';

const projectSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    clientName: { type: String, trim: true, maxlength: 200, default: '' },
    originalRequest: { type: String, trim: true, maxlength: 20_000, default: '' },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = String(ret._id);
        delete ret._id;
        return ret;
      },
    },
  }
);

export const Project = model('Project', projectSchema);
