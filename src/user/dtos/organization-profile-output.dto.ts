import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Expose, Type } from "class-transformer";
import { AddressOutputDto } from "./address-output.dto";

export class VerificationMessageOutputDto {
  @Expose()
  @ApiProperty()
  id: string;

  @Expose()
  @ApiProperty({ enum: ["ORGANIZATION", "ADMIN"] })
  senderType: "ORGANIZATION" | "ADMIN";

  @Expose()
  @ApiPropertyOptional({ type: String, nullable: true })
  senderUserId?: string | null;

  @Expose()
  @ApiProperty()
  message: string;

  @Expose()
  @ApiProperty()
  createdAt: Date;
}

export class OrganizationProfileOutputDto {
  @Expose()
  @ApiProperty()
  id: string;

  @Expose()
  @ApiProperty()
  name: string;

  @Expose()
  @ApiProperty()
  description: string;

  @Expose()
  @ApiPropertyOptional({ description: "Public category, e.g. NGO, private sector" })
  organizationType?: string | null;

  @Expose()
  @ApiPropertyOptional({ type: AddressOutputDto, nullable: true })
  @Type(() => AddressOutputDto)
  address: AddressOutputDto | null;

  @Expose()
  @ApiProperty()
  logoImageUrl: string;

  @Expose()
  @ApiPropertyOptional()
  logoImageId: string | null;

  @Expose()
  @ApiPropertyOptional()
  verificationDocumentUrl: string | null;

  @Expose()
  @ApiPropertyOptional()
  verificationDocumentId: string | null;

  @Expose()
  @ApiPropertyOptional({
    type: "array",
    nullable: true,
    items: {
      type: "object",
      properties: { id: { type: "string" }, url: { type: "string" } },
      required: ["id", "url"],
    },
  })
  verificationDocuments: Array<{ id: string; url: string }> | null;

  @Expose()
  @ApiPropertyOptional()
  verificationRequestRemarks: string | null;

  @Expose()
  @ApiPropertyOptional()
  verificationRequestedAt: Date | null;

  @Expose()
  @ApiPropertyOptional()
  verificationAdminMessage: string | null;

  @Expose()
  @ApiPropertyOptional()
  verificationMessageSentAt: Date | null;

  @Expose()
  @ApiProperty({ type: [VerificationMessageOutputDto] })
  @Type(() => VerificationMessageOutputDto)
  verificationMessages: VerificationMessageOutputDto[];
}
