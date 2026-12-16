import mongoose, { Document, Schema } from 'mongoose';
import { PERMISSIONS, Permission, USER_ROLES, UserRole } from '@gbf/shared';

export interface IRole extends Document {
  name: UserRole;
  displayName: string;
  description?: string;
  permissions: Permission[];
  isSystem: boolean;
  organizationId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<IRole>(
  {
    name: { type: String, enum: USER_ROLES, required: true },
    displayName: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    permissions: [{ type: String, enum: PERMISSIONS }],
    isSystem: { type: Boolean, default: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
  },
  { timestamps: true, collection: 'Roles' }
);

roleSchema.index({ name: 1, organizationId: 1 }, { unique: true });

export const Role = mongoose.model<IRole>('Role', roleSchema);
