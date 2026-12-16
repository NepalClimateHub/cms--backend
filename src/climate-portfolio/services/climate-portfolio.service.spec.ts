import {
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import {
  PortfolioReviewStatus,
  PortfolioVersion,
} from "@prisma/client";
import { ClimatePortfolioService } from "./climate-portfolio.service";

jest.mock("../../utils/email.util", () => ({
  EmailType: { CLIMATE_PORTFOLIO_REVIEW: "CLIMATE_PORTFOLIO_REVIEW" },
  sendEmail: jest.fn().mockResolvedValue({ success: true, message: "sent" }),
}));

describe("ClimatePortfolioService", () => {
  const prisma = {
    climatePortfolio: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  };
  const service = new ClimatePortfolioService(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it("stores shared identity outside the default portfolio draft", async () => {
    prisma.climatePortfolio.upsert.mockResolvedValue({ id: "p1" });

    await service.saveDefault("u1", { description: "Climate work" });

    expect(prisma.climatePortfolio.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          userId: "u1",
          defaultDraft: { description: "Climate work" },
        }),
      }),
    );
  });

  it("requires a username before default submission", async () => {
    prisma.user.findUnique.mockResolvedValue({ username: null });
    prisma.climatePortfolio.findUnique.mockResolvedValue({
      defaultDraft: { description: "Climate work" },
    });

    await expect(service.submitDefault("u1")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("does not unlock the Pro editor before application approval", async () => {
    prisma.climatePortfolio.findUnique.mockResolvedValue({
      proApplicationStatus: PortfolioReviewStatus.PENDING_REVIEW,
    });

    await expect(service.savePro("u1", {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("does not switch to Pro without an approved published snapshot", async () => {
    prisma.climatePortfolio.findUnique.mockResolvedValue({
      proPublished: null,
      defaultPublished: { description: "Live" },
    });

    await expect(
      service.switchVersion("u1", PortfolioVersion.PRO),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("copies an approved draft to the published snapshot", async () => {
    const portfolio = {
      id: "p1",
      userId: "u1",
      defaultStatus: PortfolioReviewStatus.PENDING_REVIEW,
      defaultDraft: { description: "Reviewed" },
      proApplicationStatus: PortfolioReviewStatus.DRAFT,
      proStatus: PortfolioReviewStatus.DRAFT,
    };
    prisma.climatePortfolio.findUnique.mockResolvedValue(portfolio);
    prisma.climatePortfolio.update.mockResolvedValue({ id: "p1" });
    prisma.user.findUnique.mockResolvedValue({
      email: "person@example.com",
      fullName: "Person",
    });

    await service.review("p1", "default", "admin1", {
      decision: PortfolioReviewStatus.APPROVED,
    });

    expect(prisma.climatePortfolio.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          defaultPublished: { description: "Reviewed" },
        }),
      }),
    );
  });

  it("publishes only an approved active snapshot at the username URL", async () => {
    prisma.user.findUnique.mockResolvedValue({
      username: "gayatri",
      fullName: "Gayatri",
      deletedAt: null,
      profilePhotoUrl: "https://example.com/photo.jpg",
      bannerImageUrl: null,
      currentRole: "Climate practitioner",
      address: { city: "Kathmandu", country: "Nepal" },
      climatePortfolio: {
        activeVersion: PortfolioVersion.PRO,
        proPublished: { profile: { headline: "Advocate" } },
        defaultPublished: null,
        updatedAt: new Date("2026-12-16T00:00:00Z"),
      },
    });

    const result = await service.findPublicByUsername("Gayatri");

    expect(result).toEqual(
      expect.objectContaining({
        username: "gayatri",
        version: PortfolioVersion.PRO,
        portfolio: { profile: { headline: "Advocate" } },
      }),
    );
  });

  it("hides users who do not have a published portfolio", async () => {
    prisma.user.findUnique.mockResolvedValue({
      username: "draft-only",
      deletedAt: null,
      climatePortfolio: {
        activeVersion: PortfolioVersion.DEFAULT,
        defaultPublished: null,
      },
    });

    await expect(
      service.findPublicByUsername("draft-only"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
