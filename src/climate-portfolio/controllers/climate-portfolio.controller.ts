import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ROLE } from "../../auth/constants/role.constant";
import { Roles } from "../../auth/decorators/role.decorator";
import { JwtAuthGuard } from "../../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../../auth/guards/roles.guard";
import {
  BaseApiResponse,
} from "../../shared/dtos/base-api-response.dto";
import { ReqContext } from "../../shared/request-context/req-context.decorator";
import { RequestContext } from "../../shared/request-context/request-context.dto";
import {
  DefaultPortfolioDto,
  ProApplicationDto,
  ProPortfolioDto,
  ReviewPortfolioDto,
  SwitchPortfolioVersionDto,
} from "../dto/climate-portfolio.dto";
import { ClimatePortfolioService } from "../services/climate-portfolio.service";

@ApiTags("Climate Practitioners")
@Controller("climate-portfolios")
export class ClimatePortfolioController {
  constructor(private readonly portfolioService: ClimatePortfolioService) {}

  @Get("public/:username")
  @ApiOperation({ summary: "Get the approved public portfolio for /people/:username" })
  async findPublic(
    @Param("username") username: string,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.findPublicByUsername(username),
      meta: {},
    };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my Climate Portfolio drafts and review states" })
  async getMine(
    @ReqContext() ctx: RequestContext,
  ): Promise<BaseApiResponse<unknown>> {
    return { data: await this.portfolioService.getMine(ctx.user!.id), meta: {} };
  }

  @Put("me/default")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create or replace my default portfolio draft" })
  async saveDefault(
    @ReqContext() ctx: RequestContext,
    @Body() input: DefaultPortfolioDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.saveDefault(ctx.user!.id, input),
      meta: {},
    };
  }

  @Post("me/default/submit")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Submit my default portfolio draft for admin review" })
  async submitDefault(
    @ReqContext() ctx: RequestContext,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.submitDefault(ctx.user!.id),
      meta: {},
    };
  }

  @Put("me/pro-application")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create or replace my Pro application draft" })
  async saveProApplication(
    @ReqContext() ctx: RequestContext,
    @Body() input: ProApplicationDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.saveProApplication(ctx.user!.id, input),
      meta: {},
    };
  }

  @Post("me/pro-application/submit")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Submit my Pro application for admin review" })
  async submitProApplication(
    @ReqContext() ctx: RequestContext,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.submitProApplication(ctx.user!.id),
      meta: {},
    };
  }

  @Put("me/pro")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create or replace my Pro portfolio draft after application approval" })
  async savePro(
    @ReqContext() ctx: RequestContext,
    @Body() input: ProPortfolioDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.savePro(ctx.user!.id, input),
      meta: {},
    };
  }

  @Post("me/pro/submit")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Submit my Pro portfolio draft for admin review" })
  async submitPro(
    @ReqContext() ctx: RequestContext,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.submitPro(ctx.user!.id),
      meta: {},
    };
  }

  @Patch("me/version")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Switch between my approved Default and Pro portfolios" })
  async switchVersion(
    @ReqContext() ctx: RequestContext,
    @Body() input: SwitchPortfolioVersionDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.switchVersion(ctx.user!.id, input.version),
      meta: {},
    };
  }

  @Get("review-queue")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(ROLE.SUPER_ADMIN, ROLE.ADMIN, ROLE.CONTENT_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "List pending default, Pro application, and Pro portfolio reviews" })
  async getReviewQueue(): Promise<BaseApiResponse<unknown>> {
    return { data: await this.portfolioService.getReviewQueue(), meta: {} };
  }

  @Patch(":id/default-review")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(ROLE.SUPER_ADMIN, ROLE.ADMIN, ROLE.CONTENT_ADMIN)
  @ApiBearerAuth()
  async reviewDefault(
    @ReqContext() ctx: RequestContext,
    @Param("id") id: string,
    @Body() input: ReviewPortfolioDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.review(id, "default", ctx.user!.id, input),
      meta: {},
    };
  }

  @Patch(":id/pro-application-review")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(ROLE.SUPER_ADMIN, ROLE.ADMIN, ROLE.CONTENT_ADMIN)
  @ApiBearerAuth()
  async reviewProApplication(
    @ReqContext() ctx: RequestContext,
    @Param("id") id: string,
    @Body() input: ReviewPortfolioDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.review(id, "pro-application", ctx.user!.id, input),
      meta: {},
    };
  }

  @Patch(":id/pro-review")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(ROLE.SUPER_ADMIN, ROLE.ADMIN, ROLE.CONTENT_ADMIN)
  @ApiBearerAuth()
  async reviewPro(
    @ReqContext() ctx: RequestContext,
    @Param("id") id: string,
    @Body() input: ReviewPortfolioDto,
  ): Promise<BaseApiResponse<unknown>> {
    return {
      data: await this.portfolioService.review(id, "pro", ctx.user!.id, input),
      meta: {},
    };
  }
}
