import mongoose, { Document, Schema } from 'mongoose';
import { USER_ROLES, UserRole } from '@gbf/shared';

export interface IUser extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  avatarUrl?: string;
  role: UserRole;
  roleId?: mongoose.Types.ObjectId;
  jobTitle?: string;
  phone?: string;
  timezone: string;
  emailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpires?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpires?: Date;
  refreshTokenHashes: string[];
  isActive: boolean;
  lastLoginAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, select: false },
    googleId: { type: String, sparse: true, index: true },
    avatarUrl: { type: String },
    role: { type: String, enum: USER_ROLES, default: 'org_admin', required: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role' },
    jobTitle: { type: String, trim: true },
    phone: { type: String, trim: true },
    timezone: { type: String, default: 'UTC' },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    refreshTokenHashes: [{ type: String, select: false }],
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'Users' }
);

userSchema.index({ organizationId: 1, role: 1 });
userSchema.index({ organizationId: 1, isActive: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
