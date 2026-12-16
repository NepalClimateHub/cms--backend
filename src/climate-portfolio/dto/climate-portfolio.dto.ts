import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { PortfolioReviewStatus, PortfolioVersion } from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

const URL_OPTIONS = { protocols: ["http", "https"], require_protocol: true };

export class PortfolioLinksDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl(URL_OPTIONS)
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl(URL_OPTIONS)
  facebook?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl(URL_OPTIONS)
  instagram?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl(URL_OPTIONS)
  linkedin?: string;
}

export class PortfolioImageDto {
  @ApiProperty()
  @IsUrl(URL_OPTIONS)
  imageUrl: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  caption?: string;
}

export class DefaultPortfolioDto {
  @ApiProperty({ description: "Portfolio biography; shared name, location, and photo come from User" })
  @IsString()
  @MaxLength(20000)
  description: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: "Email explicitly chosen for public display" })
  @IsOptional()
  @IsEmail()
  publicEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  publicPhone?: string;

  @ApiPropertyOptional({ type: PortfolioLinksDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PortfolioLinksDto)
  links?: PortfolioLinksDto;

  @ApiPropertyOptional({ type: [PortfolioImageDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PortfolioImageDto)
  gallery?: PortfolioImageDto[];
}

export class ProPortfolioProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  headline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  about?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  affiliation?: string;

  @ApiPropertyOptional({ description: "Email explicitly chosen for public display" })
  @IsOptional()
  @IsEmail()
  publicEmail?: string;

  @ApiPropertyOptional({ type: PortfolioLinksDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PortfolioLinksDto)
  links?: PortfolioLinksDto;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  expertise?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  openTo?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  canContributeWith?: string[];
}

export enum PortfolioItemType {
  PROFESSIONAL = "PROFESSIONAL",
  VOLUNTEERING = "VOLUNTEERING",
}

export class PortfolioItemDto {
  @ApiPropertyOptional({ enum: PortfolioItemType })
  @IsOptional()
  @IsEnum(PortfolioItemType)
  type?: PortfolioItemType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  organization?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  qualification?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  institution?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  year?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl(URL_OPTIONS)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl(URL_OPTIONS)
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageId?: string;
}

export class ProPortfolioDto {
  @ApiPropertyOptional({ type: ProPortfolioProfileDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProPortfolioProfileDto)
  profile?: ProPortfolioProfileDto;

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  projects?: PortfolioItemDto[];

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  education?: PortfolioItemDto[];

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  workExperience?: PortfolioItemDto[];

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  workshopsAndTrainings?: PortfolioItemDto[];

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  eventsAndConferences?: PortfolioItemDto[];

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  publications?: PortfolioItemDto[];

  @ApiPropertyOptional({ type: [PortfolioItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PortfolioItemDto)
  achievements?: PortfolioItemDto[];
}

export class ProApplicationDto {
  @ApiProperty({ description: "Why do you want a Climate Portfolio Pro profile?" })
  @IsString()
  @MinLength(20)
  @MaxLength(5000)
  motivation: string;

  @ApiPropertyOptional({ description: "Describe your climate work and experience" })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  climateExperience?: string;

  @ApiPropertyOptional({ description: "What do you hope to achieve with the Pro portfolio?" })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  portfolioGoals?: string;
}

export class SwitchPortfolioVersionDto {
  @ApiProperty({ enum: PortfolioVersion })
  @IsEnum(PortfolioVersion)
  version: PortfolioVersion;
}

export class ReviewPortfolioDto {
  @ApiProperty({
    enum: [
      PortfolioReviewStatus.APPROVED,
      PortfolioReviewStatus.REJECTED,
      PortfolioReviewStatus.NEEDS_CLARIFICATION,
    ],
  })
  @IsEnum(PortfolioReviewStatus)
  decision: PortfolioReviewStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  message?: string;
}
