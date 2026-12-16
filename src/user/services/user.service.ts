import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  ActivityAction,
  ActivityEntity,
  Address,
  Organizations,
  Prisma,
  User as UserEntity,
  UserType,
} from "@prisma/client";
// import { compare, hash } from "bcrypt";
import { plainToClass } from "class-transformer";
import { AppLogger } from "../../shared/logger/logger.service";
import { RequestContext } from "../../shared/request-context/request-context.dto";
import { CreateUserInput } from "../dtos/user-create-input.dto";
import { UpdateMyOrganizationInput } from "../dtos/update-my-organization.dto";
import { UserOutput } from "../dtos/user-output.dto";
import { UpdateUserInput } from "../dtos/user-update-input.dto";
import { PrismaService } from "../../shared/prisma-module/prisma.service";
import { ActivityLogService } from "../../activity-log/activity-log.service";
import * as bcrypt from "bcrypt";

@Injectable()
export class UserService {
  constructor(
    private readonly logger: AppLogger,
    private readonly prismaService: PrismaService,
    private readonly activityLogService: ActivityLogService,
  ) {
    this.logger.setContext(UserService.name);
  }
  async createUser(
    ctx: RequestContext,
    input: CreateUserInput,
  ): Promise<UserOutput> {
    this.logger.log(ctx, `${this.createUser.name} was called`);

    const existingUser = await this.prismaService.user.findUnique({
      where: { email: input.email },
    });

    if (existingUser) {
      throw new BadRequestException("Email is already registered");
    }

    const username = input.username.trim().toLowerCase();
    const existingUsername = await this.prismaService.user.findUnique({
      where: { username },
    });
    if (existingUsername) {
      throw new BadRequestException("Username is already taken");
    }

    // Create organization and link it if user type is ORGANIZATION
    let organizationId: string | undefined = undefined;
    let registrationAddressId: string | undefined = undefined;

    if (input.role === UserType.ORGANIZATION) {
      // Create address if province or district is provided
      if (input.province || input.district) {
        const address = await this.prismaService.address.create({
          data: {
            state: input.province,
            city: input.district,
          },
        });
        registrationAddressId = address.id;
      }

      // Create organization
      const organizationType =
        input.orgType != null && input.orgType.trim() !== ""
          ? input.orgType.trim()
          : null;

      const organization = await this.prismaService.organizations.create({
        data: {
          name: input.orgName || input.name,
          description: "",
          addressId: registrationAddressId,
          organizationType,
        },
      });
      organizationId = organization.id;
    }

    // Save user to the database
    const user = await this.prismaService.user.create({
      data: {
        fullName: input.name,
        username,
        email: input.email,
        password: await bcrypt.hash(input.password, 10),
        isEmailVerified: false,
        userType: input.role,
        organizationId,
        addressId: registrationAddressId,
        i_am: input.iAm,
      },
    });

    return this.toUserOutput(user);
  }

  async validateUsernamePassword(
    ctx: RequestContext,
    email: string,
    pass: string,
  ): Promise<UserOutput> {
    this.logger.log(ctx, `${this.validateUsernamePassword.name} was called`);

    const user = await this.prismaService.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) throw new UnauthorizedException("User not found.");
    const match = await bcrypt.compare(pass, user.password);
    if (!match) throw new UnauthorizedException("Email or password mismatch.");

    // Use toUserOutput so `role` is set from Prisma `userType` (plainToClass alone does not map that).
    return this.toUserOutput(user);
  }

  async findByEmail(
    ctx: RequestContext,
    email: string,
  ): Promise<UserOutput | null> {
    this.logger.log(ctx, `${this.findByEmail.name} was called`);

    const user = await this.prismaService.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) {
      return null;
    }

    return plainToClass(UserOutput, user, {
      excludeExtraneousValues: true,
    });
  }

  async findByIdWithPassword(
    ctx: RequestContext,
    userId: string,
  ): Promise<any> {
    this.logger.log(ctx, `${this.findByIdWithPassword.name} was called`);

    const user = await this.prismaService.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return null;
    }

    return user; // Return raw user data including password
  }

  async setPasswordResetToken(
    ctx: RequestContext,
    email: string,
    token: string,
    expiresAt: Date,
  ): Promise<{ id: string; email: string; fullName: string } | null> {
    this.logger.log(ctx, `${this.setPasswordResetToken.name} was called`);

    const user = await this.prismaService.user.findUnique({
      where: { email },
      select: { id: true, email: true, fullName: true },
    });
    if (!user) return null;

    await this.prismaService.user.update({
      where: { id: user.id },
      data: { resetPasswordToken: token, resetPasswordExpires: expiresAt },
    });
    return user;
  }

  async resetPasswordWithToken(
    ctx: RequestContext,
    token: string,
    password: string,
  ): Promise<{ email: string; fullName: string } | null> {
    this.logger.log(ctx, `${this.resetPasswordWithToken.name} was called`);

    const user = await this.prismaService.user.findFirst({
      where: {
        resetPasswordToken: token,
        resetPasswordExpires: { gt: new Date() },
      },
      select: { id: true, email: true, fullName: true },
    });
    if (!user) return null;

    const result = await this.prismaService.user.updateMany({
      where: {
        id: user.id,
        resetPasswordToken: token,
        resetPasswordExpires: { gt: new Date() },
      },
      data: {
        password: await bcrypt.hash(password, 10),
        resetPasswordToken: null,
        resetPasswordExpires: null,
        sessionsRevokedAt: new Date(),
      },
    });
    if (result.count !== 1) return null;
    return user;
  }

  async getUsers(
    ctx: RequestContext,
    limit: number,
    offset: number,
  ): Promise<{ users: UserOutput[]; count: number }> {
    this.logger.log(ctx, `${this.getUsers.name} was called`);

    const canReadVerificationMessages =
      ctx.user?.userType === UserType.ADMIN ||
      ctx.user?.userType === UserType.SUPER_ADMIN;
    const [users, count] = await Promise.all([
      this.prismaService.user.findMany({
        take: limit,
        skip: offset,
        orderBy: {
          createdAt: "desc",
        },
        include: {
          organization: {
            include: {
              address: true,
              ...(canReadVerificationMessages
                ? { verificationMessages: { orderBy: { createdAt: "asc" } } }
                : {}),
            },
          },
        },
      }),
      this.prismaService.user.count(),
    ]);

    const usersOutput = await Promise.all(
      users.map((u) => {
        const preloaded: Organizations | null | undefined = u.organization
          ? u.organization.deletedAt
            ? null
            : u.organization
          : undefined;
        return this.toUserOutput(u, preloaded, canReadVerificationMessages);
      }),
    );

    return { users: usersOutput, count };
  }

  async findById(ctx: RequestContext, id: string): Promise<UserOutput> {
    this.logger.log(ctx, `${this.findById.name} was called`);

    const user = await this.prismaService.user.findUnique({
      where: {
        id,
      },
    });

    if (!user) throw new UnauthorizedException("User not found.");

    const canReadVerificationMessages =
      ctx.user?.id === id ||
      ctx.user?.userType === UserType.ADMIN ||
      ctx.user?.userType === UserType.SUPER_ADMIN;
    return this.toUserOutput(user, undefined, canReadVerificationMessages);
  }

  private async resolveOrganizationForUser(user: {
    id: string;
    email: string;
    userType: UserType;
    organizationId: string | null;
  }, includeVerificationMessages = false) {
    if (!user.organizationId) {
      return null;
    }
    return this.prismaService.organizations.findFirst({
      where: { id: user.organizationId, deletedAt: null },
      include: {
        address: true,
        ...(includeVerificationMessages
          ? { verificationMessages: { orderBy: { createdAt: "asc" } } }
          : {}),
      },
    });
  }

  private async toUserOutput(
    user: UserEntity,
    /** When set, skip org lookup (used by list to avoid N+1 queries). */
    preloadedOrg?: (Organizations & { address?: Address | null }) | null,
    includeVerificationMessages = false,
  ): Promise<UserOutput> {
    const [org, profileAddress] = await Promise.all([
      preloadedOrg !== undefined
        ? preloadedOrg
        : this.resolveOrganizationForUser(user, includeVerificationMessages),
      user.addressId
        ? this.prismaService.address.findUnique({ where: { id: user.addressId } })
        : null,
    ]);
    // Plain object (not a class instance) so ClassSerializerInterceptor does not
    // drop `role` / nested `organization` when serializing GET /users/me.
    const verificationOrg = org as (Organizations & {
      verificationDocuments?: unknown;
      verificationAdminMessage?: string | null;
      verificationMessageSentAt?: Date | null;
      verificationMessages?: Array<{
        id: string;
        senderType: "ORGANIZATION" | "ADMIN";
        senderUserId: string | null;
        message: string;
        createdAt: Date;
      }>;
    }) | null;
    const organizationPayload =
      org === null
        ? null
        : {
          id: org.id,
          name: org.name,
          description: org.description,
          organizationType: org.organizationType ?? null,
          address: org.address
            ? {
              street: org.address.street,
              country: org.address.country,
              city: org.address.city,
              state: org.address.state,
              postcode: org.address.postcode,
            }
            : null,
          logoImageUrl: user.profilePhotoUrl,
          logoImageId: user.profilePhotoId,
          bannerImageUrl: user.bannerImageUrl,
          bannerImageId: user.bannerImageId,
          socials: user.socials,
          verificationDocumentUrl: org.verificationDocumentUrl ?? null,
          verificationDocumentId: org.verificationDocumentId ?? null,
          verificationDocuments: Array.isArray(verificationOrg?.verificationDocuments)
            ? verificationOrg.verificationDocuments
            : org.verificationDocumentUrl && org.verificationDocumentId
              ? [{ id: org.verificationDocumentId, url: org.verificationDocumentUrl }]
              : [],
          verificationRequestRemarks: org.verificationRequestRemarks ?? null,
          verificationRequestedAt: org.verificationRequestedAt
            ? org.verificationRequestedAt.toISOString()
            : null,
          verificationAdminMessage: verificationOrg?.verificationAdminMessage ?? null,
          verificationMessageSentAt: verificationOrg?.verificationMessageSentAt
            ? verificationOrg.verificationMessageSentAt.toISOString()
            : null,
          verificationMessages: (verificationOrg?.verificationMessages ?? []).map(
            (verificationMessage) => ({
              id: verificationMessage.id,
              senderType: verificationMessage.senderType,
              senderUserId: verificationMessage.senderUserId,
              message: verificationMessage.message,
              createdAt: verificationMessage.createdAt.toISOString(),
            }),
          ),
        };

    return {
      id: user.id,
      username: user.username,
      address: profileAddress
        ? {
            street: profileAddress.street ?? undefined,
            country: profileAddress.country ?? undefined,
            city: profileAddress.city ?? undefined,
            state: profileAddress.state ?? undefined,
            postcode: profileAddress.postcode ?? undefined,
          }
        : null,
      email: user.email,
      fullName: user.fullName,
      isEmailVerified: user.isEmailVerified,
      isVerifiedByAdmin: user.isVerifiedByAdmin,
      isSuperAdmin: user.userType === UserType.SUPER_ADMIN,
      role: user.userType,
      gender: user.gender,
      phoneCountryCode: user.phoneCountryCode,
      phoneNumber: user.phoneNumber,
      profilePhotoUrl: user.profilePhotoUrl,
      profilePhotoId: user.profilePhotoId,
      bio: user.bio,
      currentRole: user.currentRole,
      iAm: user.i_am,
      bannerImageId: user.bannerImageId,
      bannerImageUrl: user.bannerImageUrl,
      socials: user.socials,
      createdAt:
        user.createdAt instanceof Date
          ? user.createdAt.toISOString()
          : (user.createdAt as unknown as string),
      updatedAt:
        user.updatedAt instanceof Date
          ? user.updatedAt.toISOString()
          : (user.updatedAt as unknown as string),
      organization: organizationPayload,
    } as UserOutput;
  }

  async updateMyOrganization(
    ctx: RequestContext,
    input: UpdateMyOrganizationInput,
  ): Promise<UserOutput> {
    this.logger.log(ctx, `${this.updateMyOrganization.name} was called`);

    const userId = ctx.user!.id;
    const user = await this.prismaService.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new UnauthorizedException();
    }
    const org = await this.resolveOrganizationForUser(user);
    if (!org || user.organizationId !== org.id) {
      throw new BadRequestException(
        "No organization is linked to your account. Ask an administrator to set User.organizationId for your organization.",
      );
    }

    const hasLogoPatch =
      input.logoImageUrl !== undefined || input.logoImageId !== undefined;
    const hasBannerPatch =
      input.bannerImageUrl !== undefined || input.bannerImageId !== undefined;
    const hasSocialsPatch = input.socials !== undefined;
    const hasProfilePatch =
      input.name !== undefined ||
      input.description !== undefined ||
      input.organizationType !== undefined;
    const hasAddressPatch = input.address !== undefined;
    const hasVerificationPatch =
      input.verificationDocumentUrl !== undefined ||
      input.verificationDocumentId !== undefined ||
      input.verificationDocuments !== undefined ||
      input.verificationRequestRemarks !== undefined;

    if (
      !hasLogoPatch &&
      !hasBannerPatch &&
      !hasSocialsPatch &&
      !hasProfilePatch &&
      !hasAddressPatch &&
      !hasVerificationPatch
    ) {
      throw new BadRequestException("No updates provided.");
    }

    const orgData: Prisma.OrganizationsUpdateInput = {};
    const userData: Prisma.UserUpdateInput = {};

    if (hasLogoPatch) {
      if (input.logoImageUrl !== undefined) {
        userData.profilePhotoUrl = input.logoImageUrl;
      }
      if (input.logoImageId !== undefined) {
        userData.profilePhotoId = input.logoImageId;
      }
    }

    if (hasBannerPatch) {
      if (input.bannerImageUrl !== undefined) {
        userData.bannerImageUrl = input.bannerImageUrl;
      }
      if (input.bannerImageId !== undefined) {
        userData.bannerImageId = input.bannerImageId;
      }
    }

    if (hasSocialsPatch) {
      userData.socials = input.socials;
    }

    if (hasProfilePatch) {
      if (input.name !== undefined) {
        orgData.name = input.name;
      }
      if (input.description !== undefined) {
        orgData.description = input.description;
      }
      if (input.organizationType !== undefined) {
        orgData.organizationType = input.organizationType;
      }
    }

    if (hasAddressPatch && input.address) {
      const a = input.address;
      const addressPatch: Prisma.AddressUpdateInput = {};
      if (a.street !== undefined) {
        addressPatch.street = a.street;
      }
      if (a.country !== undefined) {
        addressPatch.country = a.country;
      }
      if (a.city !== undefined) {
        addressPatch.city = a.city;
      }
      if (a.state !== undefined) {
        addressPatch.state = a.state;
      }
      if (a.postcode !== undefined) {
        addressPatch.postcode = a.postcode;
      }
      if (Object.keys(addressPatch).length === 0) {
        // empty object — nothing to persist
      } else if (org.addressId) {
        await this.prismaService.address.update({
          where: { id: org.addressId },
          data: addressPatch,
        });
        if (user.addressId !== org.addressId) {
          userData.address = { connect: { id: org.addressId } };
        }
      } else {
        const created = await this.prismaService.address.create({
          data: {
            street: a.street ?? null,
            country: a.country ?? null,
            city: a.city ?? null,
            state: a.state ?? null,
            postcode: a.postcode ?? null,
          },
        });
        orgData.address = { connect: { id: created.id } };
        userData.address = { connect: { id: created.id } };
      }
    }

    if (hasVerificationPatch) {
      if (user.isVerifiedByAdmin) {
        throw new BadRequestException("Your organization is already verified.");
      }
      if (input.verificationRequestRemarks !== undefined) {
        orgData.verificationRequestRemarks = input.verificationRequestRemarks;
      }
      if (
        input.verificationDocumentUrl !== undefined ||
        input.verificationDocumentId !== undefined
      ) {
        const url =
          input.verificationDocumentUrl ?? org.verificationDocumentUrl;
        const docId =
          input.verificationDocumentId ?? org.verificationDocumentId;
        if (!url || !docId) {
          throw new BadRequestException(
            "Verification requires both document URL and document id.",
          );
        }
        orgData.verificationDocumentUrl = url;
        orgData.verificationDocumentId = docId;
        orgData.verificationRequestedAt = new Date();
      }
      if (input.verificationDocuments !== undefined) {
        if (input.verificationDocuments.length === 0 || input.verificationDocuments.length > 3) {
          throw new BadRequestException("Submit between one and three verification documents.");
        }
        const documents = input.verificationDocuments.map((document) => ({
          id: document.id?.trim(),
          url: document.url?.trim(),
        }));
        if (documents.some((document) => !document.id || !document.url)) {
          throw new BadRequestException("Each verification document needs an id and URL.");
        }
        (orgData as Prisma.OrganizationsUpdateInput & { verificationDocuments?: unknown }).verificationDocuments = documents;
        // Keep legacy fields populated for existing API consumers.
        orgData.verificationDocumentId = documents[0].id;
        orgData.verificationDocumentUrl = documents[0].url;
        orgData.verificationRequestedAt = new Date();
        (orgData as Prisma.OrganizationsUpdateInput & { verificationAdminMessage?: string | null }).verificationAdminMessage = null;
        (orgData as Prisma.OrganizationsUpdateInput & { verificationMessageSentAt?: Date | null }).verificationMessageSentAt = null;
      }
    }

    if (Object.keys(orgData).length > 0) {
      await this.prismaService.$transaction(async (tx) => {
        await tx.organizations.update({
          where: { id: org.id },
          data: orgData,
        });
        const remarks = input.verificationRequestRemarks?.trim();
        if (remarks) {
          await (tx as unknown as {
            organizationVerificationMessage: { create: (args: unknown) => Promise<unknown> };
          }).organizationVerificationMessage.create({
            data: {
              organizationId: org.id,
              senderType: "ORGANIZATION",
              senderUserId: userId,
              message: remarks,
            },
          });
        }
      });
    }

    if (Object.keys(userData).length > 0) {
      await this.prismaService.user.update({
        where: { id: userId },
        data: userData,
      });
    }

    return this.findById(ctx, userId);
  }

  async getUserById(ctx: RequestContext, id: string): Promise<UserOutput> {
    this.logger.log(ctx, `${this.getUserById.name} was called`);

    return this.findById(ctx, id);
  }

  async findByUsername(
    ctx: RequestContext,
    username: string,
  ): Promise<UserOutput> {
    this.logger.log(ctx, `${this.findByUsername.name} was called`);

    return plainToClass(
      UserOutput,
      {},
      {
        excludeExtraneousValues: true,
      },
    );
  }

  async updateUser(
    ctx: RequestContext,
    userId: string,
    input: UpdateUserInput,
  ): Promise<UserOutput> {
    this.logger.log(ctx, `${this.updateUser.name} was called`);

    const roleFieldsTouched = input.role !== undefined;
    const verificationFlagTouched = input.isVerifiedByAdmin !== undefined;
    if (roleFieldsTouched || verificationFlagTouched) {
      if (!ctx.user?.id) {
        throw new UnauthorizedException();
      }
      const actor = await this.prismaService.user.findUnique({
        where: { id: ctx.user.id },
      });
      if (actor?.userType !== UserType.SUPER_ADMIN) {
        if (roleFieldsTouched) {
          throw new ForbiddenException(
            "Only a super admin can change user type",
          );
        }
        throw new ForbiddenException(
          "Only a super admin can change admin verification status",
        );
      }
    }

    // Password and email-verification are credentials. SUPER_ADMIN may set
    // them for anyone, including themselves; ADMIN only for non-super-admins
    // other than themselves; everyone else uses /auth/change-password.
    if (input.password !== undefined || input.isEmailVerified !== undefined) {
      if (!ctx.user?.id) {
        throw new UnauthorizedException();
      }
      const isSelf = ctx.user.id === userId;
      const [actor, target] = await Promise.all([
        this.prismaService.user.findUnique({ where: { id: ctx.user.id } }),
        isSelf ? null : this.prismaService.user.findUnique({ where: { id: userId } }),
      ]);
      const actorType = actor?.userType;
      if (actorType !== UserType.SUPER_ADMIN) {
        if (isSelf) {
          throw new ForbiddenException(
            "Use change password to update your own password",
          );
        }
        if (
          actorType !== UserType.ADMIN ||
          target?.userType === UserType.SUPER_ADMIN
        ) {
          throw new ForbiddenException(
            "Not allowed to change this user's credentials",
          );
        }
      }
    }

    // Map name to fullName for Prisma; `role` maps to Prisma `userType`
    const { name, role, username, address, ...rest } = input;
    const updateData: Record<string, unknown> = { ...rest };
    if (name !== undefined) {
      updateData.fullName = name;
    }
    if (role !== undefined) {
      updateData.userType = role;
    }
    if (username !== undefined) {
      const normalizedUsername = username.trim().toLowerCase();
      const existingUsername = await this.prismaService.user.findFirst({
        where: {
          username: normalizedUsername,
          id: { not: userId },
        },
        select: { id: true },
      });
      if (existingUsername) {
        throw new BadRequestException("Username is already taken");
      }
      updateData.username = normalizedUsername;
    }
    if (address !== undefined) {
      updateData.address = {
        upsert: {
          create: address,
          update: address,
        },
      };
    }

    if (input.password) {
      updateData.password = await bcrypt.hash(input.password, 10);
      updateData.sessionsRevokedAt = new Date();
    } else {
      delete updateData.password;
    }

    if (input.phoneNumber !== undefined) {
      const trimmed = input.phoneNumber?.trim();
      updateData.phoneNumber = trimmed ? trimmed : null;
    }

    const user = await this.prismaService.user.update({
      where: {
        id: userId,
      },
      data: updateData,
    });

    return this.toUserOutput(user);
  }

  // Internal credential writes for flows that already proved who the caller is
  // (change-password checked the current password, verify-email checked the
  // token). They skip updateUser's HTTP-facing credential guard on purpose.
  async setPassword(
    ctx: RequestContext,
    userId: string,
    password: string,
  ): Promise<void> {
    this.logger.log(ctx, `${this.setPassword.name} was called`);
    await this.prismaService.user.update({
      where: { id: userId },
      data: {
        password: await bcrypt.hash(password, 10),
        sessionsRevokedAt: new Date(),
      },
    });
  }

  async markEmailVerified(ctx: RequestContext, userId: string): Promise<void> {
    this.logger.log(ctx, `${this.markEmailVerified.name} was called`);
    await this.prismaService.user.update({
      where: { id: userId },
      data: { isEmailVerified: true },
    });
  }

  async revokeSessions(ctx: RequestContext, userId: string): Promise<void> {
    this.logger.log(ctx, `${this.revokeSessions.name} was called`);
    await this.prismaService.user.update({
      where: { id: userId },
      data: { sessionsRevokedAt: new Date() },
    });
  }

  async promoteUser(
    ctx: RequestContext,
    userId: string,
    newRole: UserType,
  ): Promise<UserOutput> {
    this.logger.log(ctx, `${this.promoteUser.name} was called`);

    const user = await this.prismaService.user.update({
      where: { id: userId },
      data: { userType: newRole },
    });

    return this.toUserOutput(user);
  }

  async deleteUser(ctx: RequestContext, id: string): Promise<UserOutput> {
    this.logger.log(ctx, `${this.deleteUser.name} was called for ID ${id}`);

    if (!ctx.user?.id) {
      throw new UnauthorizedException();
    }

    const actorRole = ctx.user.userType;
    if (actorRole !== UserType.SUPER_ADMIN && actorRole !== UserType.ADMIN) {
      throw new ForbiddenException(
        "Only Super Admin and Admin can delete users.",
      );
    }

    if (ctx.user.id === id) {
      throw new BadRequestException("You cannot delete your own user account.");
    }

    const user = await this.prismaService.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException("User not found.");
    }

    if (actorRole === UserType.ADMIN && user.userType === UserType.SUPER_ADMIN) {
      throw new ForbiddenException("Admins cannot delete Super Admin accounts.");
    }

    const output = await this.toUserOutput(user);

    // Hard delete frees the globally unique email. The linked organization and
    // authored content are intentionally kept; blogs are only detached.
    await this.prismaService.$transaction([
      this.prismaService.blog.updateMany({
        where: { authorId: id },
        data: { authorId: null },
      }),
      this.prismaService.user.delete({ where: { id } }),
    ]);

    // Log the activity details (who deleted what)
    const targetName = user.fullName || user.email;
    this.activityLogService.logActivity(
      ctx,
      ActivityAction.DELETE,
      ActivityEntity.USER,
      user.id,
      `${targetName} (${user.userType})`,
    );

    return output;
  }
}
