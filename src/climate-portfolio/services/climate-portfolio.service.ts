import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  PortfolioReviewStatus,
  PortfolioVersion,
  ClimatePortfolio,
  Prisma,
} from "@prisma/client";
import { PrismaService } from "../../shared/prisma-module/prisma.service";
import { EmailType, sendEmail } from "../../utils/email.util";
import {
  DefaultPortfolioDto,
  ProApplicationDto,
  ProPortfolioDto,
  ReviewPortfolioDto,
} from "../dto/climate-portfolio.dto";

type ReviewTarget = "default" | "pro-application" | "pro";

@Injectable()
export class ClimatePortfolioService {
  constructor(private readonly prisma: PrismaService) {}

  getMine(userId: string) {
    return this.prisma.climatePortfolio.findUnique({ where: { userId } });
  }

  async saveDefault(userId: string, input: DefaultPortfolioDto) {
    const draft = input as unknown as Prisma.InputJsonValue;
    return this.prisma.climatePortfolio.upsert({
      where: { userId },
      create: { userId, defaultDraft: draft },
      update: {
        defaultDraft: draft,
        defaultStatus: PortfolioReviewStatus.DRAFT,
        defaultReviewMessage: null,
      },
    });
  }

  async submitDefault(userId: string) {
    const [user, portfolio] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.climatePortfolio.findUnique({ where: { userId } }),
    ]);
    this.assertPublishableUser(user?.username);
    if (!portfolio?.defaultDraft) {
      throw new BadRequestException("Create the default portfolio before submitting it");
    }
    return this.prisma.climatePortfolio.update({
      where: { userId },
      data: {
        defaultStatus: PortfolioReviewStatus.PENDING_REVIEW,
        defaultSubmittedAt: new Date(),
        defaultReviewMessage: null,
      },
    });
  }

  async saveProApplication(userId: string, input: ProApplicationDto) {
    const existing = await this.prisma.climatePortfolio.findUnique({
      where: { userId },
    });
    if (existing?.proApplicationStatus === PortfolioReviewStatus.APPROVED) {
      throw new BadRequestException("The Pro application is already approved");
    }
    if (existing?.proApplicationStatus === PortfolioReviewStatus.PENDING_REVIEW) {
      throw new BadRequestException("The Pro application is currently under review");
    }
    const application = input as unknown as Prisma.InputJsonValue;
    return this.prisma.climatePortfolio.upsert({
      where: { userId },
      create: { userId, proApplication: application },
      update: {
        proApplication: application,
        proApplicationStatus: PortfolioReviewStatus.DRAFT,
        proApplicationMessage: null,
      },
    });
  }

  async submitProApplication(userId: string) {
    const portfolio = await this.prisma.climatePortfolio.findUnique({
      where: { userId },
    });
    if (!portfolio?.proApplication) {
      throw new BadRequestException("Complete the Pro application before submitting it");
    }
    if (portfolio.proApplicationStatus === PortfolioReviewStatus.APPROVED) {
      throw new BadRequestException("The Pro application is already approved");
    }
    return this.prisma.climatePortfolio.update({
      where: { userId },
      data: {
        proApplicationStatus: PortfolioReviewStatus.PENDING_REVIEW,
        proApplicationSubmittedAt: new Date(),
        proApplicationMessage: null,
      },
    });
  }

  async savePro(userId: string, input: ProPortfolioDto) {
    const portfolio = await this.requirePortfolio(userId);
    if (portfolio.proApplicationStatus !== PortfolioReviewStatus.APPROVED) {
      throw new BadRequestException("The Pro application must be approved first");
    }
    return this.prisma.climatePortfolio.update({
      where: { userId },
      data: {
        proDraft: input as unknown as Prisma.InputJsonValue,
        proStatus: PortfolioReviewStatus.DRAFT,
        proReviewMessage: null,
      },
    });
  }

  async submitPro(userId: string) {
    const [user, portfolio] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.requirePortfolio(userId),
    ]);
    this.assertPublishableUser(user?.username);
    if (portfolio.proApplicationStatus !== PortfolioReviewStatus.APPROVED) {
      throw new BadRequestException("The Pro application must be approved first");
    }
    if (!portfolio.proDraft) {
      throw new BadRequestException("Create the Pro portfolio before submitting it");
    }
    return this.prisma.climatePortfolio.update({
      where: { userId },
      data: {
        proStatus: PortfolioReviewStatus.PENDING_REVIEW,
        proSubmittedAt: new Date(),
        proReviewMessage: null,
      },
    });
  }

  async switchVersion(userId: string, version: PortfolioVersion) {
    const portfolio = await this.requirePortfolio(userId);
    const published =
      version === PortfolioVersion.PRO
        ? portfolio.proPublished
        : portfolio.defaultPublished;
    if (!published) {
      throw new BadRequestException(
        `${version === PortfolioVersion.PRO ? "Pro" : "Default"} portfolio must be approved before switching`,
      );
    }
    return this.prisma.climatePortfolio.update({
      where: { userId },
      data: { activeVersion: version },
    });
  }

  async findPublicByUsername(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      include: { address: true, climatePortfolio: true },
    });
    const portfolio = user?.climatePortfolio;
    if (!user || user.deletedAt || !portfolio) {
      throw new NotFoundException("Climate Practitioner portfolio not found");
    }
    const content =
      portfolio.activeVersion === PortfolioVersion.PRO
        ? portfolio.proPublished
        : portfolio.defaultPublished;
    if (!content) {
      throw new NotFoundException("Climate Practitioner portfolio not found");
    }
    return {
      username: user.username,
      fullName: user.fullName,
      profilePhotoUrl: user.profilePhotoUrl,
      bannerImageUrl: user.bannerImageUrl,
      currentRole: user.currentRole,
      location: user.address
        ? {
            street: user.address.street,
            city: user.address.city,
            state: user.address.state,
            country: user.address.country,
          }
        : null,
      version: portfolio.activeVersion,
      portfolio: content,
      updatedAt: portfolio.updatedAt,
    };
  }

  getReviewQueue() {
    return this.prisma.climatePortfolio.findMany({
      where: {
        OR: [
          { defaultStatus: PortfolioReviewStatus.PENDING_REVIEW },
          { proApplicationStatus: PortfolioReviewStatus.PENDING_REVIEW },
          { proStatus: PortfolioReviewStatus.PENDING_REVIEW },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            email: true,
            profilePhotoUrl: true,
          },
        },
      },
      orderBy: { updatedAt: "asc" },
    });
  }

  async review(
    id: string,
    target: ReviewTarget,
    reviewerId: string,
    input: ReviewPortfolioDto,
  ) {
    if (input.decision === PortfolioReviewStatus.DRAFT ||
        input.decision === PortfolioReviewStatus.PENDING_REVIEW) {
      throw new BadRequestException("Choose approved, rejected, or needs clarification");
    }
    const message = input.message?.trim();
    if (input.decision !== PortfolioReviewStatus.APPROVED && !message) {
      throw new BadRequestException("A message is required for this decision");
    }
    const portfolio = await this.prisma.climatePortfolio.findUnique({
      where: { id },
    });
    if (!portfolio) {
      throw new NotFoundException("Climate portfolio not found");
    }
    this.assertPending(portfolio, target);
    const reviewedAt = new Date();
    if (target === "default") {
      const updated = await this.prisma.climatePortfolio.update({
        where: { id },
        data: {
          defaultStatus: input.decision,
          defaultReviewMessage: message ?? null,
          defaultReviewedAt: reviewedAt,
          defaultReviewedById: reviewerId,
          ...(input.decision === PortfolioReviewStatus.APPROVED
            ? { defaultPublished: portfolio.defaultDraft! }
            : {}),
        },
      });
      await this.sendReviewEmail(portfolio.userId, target, input.decision, message);
      return updated;
    }
    if (target === "pro-application") {
      const updated = await this.prisma.climatePortfolio.update({
        where: { id },
        data: {
          proApplicationStatus: input.decision,
          proApplicationMessage: message ?? null,
          proApplicationReviewedAt: reviewedAt,
          proApplicationReviewedById: reviewerId,
        },
      });
      await this.sendReviewEmail(portfolio.userId, target, input.decision, message);
      return updated;
    }
    const updated = await this.prisma.climatePortfolio.update({
      where: { id },
      data: {
        proStatus: input.decision,
        proReviewMessage: message ?? null,
        proReviewedAt: reviewedAt,
        proReviewedById: reviewerId,
        ...(input.decision === PortfolioReviewStatus.APPROVED
          ? { proPublished: portfolio.proDraft! }
          : {}),
      },
    });
    await this.sendReviewEmail(portfolio.userId, target, input.decision, message);
    return updated;
  }

  private async requirePortfolio(userId: string) {
    const portfolio = await this.prisma.climatePortfolio.findUnique({
      where: { userId },
    });
    if (!portfolio) {
      throw new NotFoundException("Climate portfolio not found");
    }
    return portfolio;
  }

  private assertPublishableUser(username?: string | null) {
    if (!username) {
      throw new BadRequestException(
        "Choose a username in Profile Settings before submitting a portfolio",
      );
    }
  }

  private assertPending(
    portfolio: ClimatePortfolio,
    target: ReviewTarget,
  ) {
    const status =
      target === "default"
        ? portfolio.defaultStatus
        : target === "pro-application"
          ? portfolio.proApplicationStatus
          : portfolio.proStatus;
    if (status !== PortfolioReviewStatus.PENDING_REVIEW) {
      throw new BadRequestException("This item is not pending review");
    }
  }

  private async sendReviewEmail(
    userId: string,
    target: ReviewTarget,
    decision: PortfolioReviewStatus,
    message?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, fullName: true },
    });
    if (!user) return;
    await sendEmail(EmailType.CLIMATE_PORTFOLIO_REVIEW, {
      to: user.email,
      fullName: user.fullName,
      portfolioLabel:
        target === "default"
          ? "Default Climate Portfolio"
          : target === "pro-application"
            ? "Climate Portfolio Pro application"
            : "Climate Portfolio Pro",
      reviewDecision: decision.replaceAll("_", " ").toLowerCase(),
      reviewMessage: message,
    });
  }
}
