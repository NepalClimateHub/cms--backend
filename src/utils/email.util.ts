import { EmailClient } from "@azure/communication-email";
import * as handlebars from "handlebars";
import * as fs from "fs";
import * as path from "path";
import { ConfigService } from "@nestjs/config";

export enum EmailType {
  EMAIL_VERIFICATION = "EMAIL_VERIFICATION",
  WELCOME_EMAIL = "WELCOME_EMAIL",
  EMAIL_VERIFIED = "EMAIL_VERIFIED",
  PASSWORD_RESET = "PASSWORD_RESET",
  PASSWORD_RESET_SUCCESS = "PASSWORD_RESET_SUCCESS",
  ORGANIZATION_VERIFIED = "ORGANIZATION_VERIFIED",
  CERTIFICATE_VERIFICATION = "CERTIFICATE_VERIFICATION",
  CLIMATE_PORTFOLIO_REVIEW = "CLIMATE_PORTFOLIO_REVIEW",
  DB_BACKUP = "DB_BACKUP",
}

export interface EmailMetadata {
  to: string;
  subject?: string;
  fullName?: string;
  verificationCode?: string;
  resetLink?: string;
  organizationName?: string;
  backupDate?: string;
  attachments?: Array<{
    name: string;
    contentType: string;
    contentInBase64: string;
  }>;
  [key: string]: any;
}

export interface EmailConfig {
  connectionString: string;
  senderAddress: string;
}

class EmailService {
  private client?: EmailClient;
  private config: EmailConfig;

  constructor(private configService?: ConfigService) {
    this.config = {
      connectionString:
        this.configService?.get("azureEmail.connectionString") ||
        process.env.AZURE_COMMUNICATION_CONNECTION_STRING ||
        "",
      senderAddress:
        this.configService?.get("azureEmail.senderAddress") ||
        process.env.SENDER_EMAIL_ADDRESS ||
        "",
    };

  }

  private getClient(): EmailClient | null {
    if (this.client) {
      return this.client;
    }

    // Email is optional in local/dev setups, so missing Azure config should not stop the API from booting.
    if (!this.config.connectionString || !this.config.senderAddress) {
      console.warn(
        "Azure email is not configured. Skipping email send.",
      );
      return null;
    }

    try {
      this.client = new EmailClient(this.config.connectionString);
      return this.client;
    } catch (error) {
      console.error("Failed to initialize Azure email client:", error);
      return null;
    }
  }

  private async getTemplate(templateName: string): Promise<string> {
    const fileName = `${templateName}.hbs`;
    // Development reads src/templates; production builds copy templates beside
    // the compiled source, so resolve that location first as well.
    const candidates = [
      path.resolve(__dirname, "..", "templates", fileName),
      path.join(process.cwd(), "src", "templates", fileName),
      path.join(process.cwd(), "dist", "src", "templates", fileName),
    ];
    const templatePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!templatePath) {
      throw new Error(`Template not found: ${fileName}`);
    }
    return fs.readFileSync(templatePath, "utf8");
  }

  private async renderTemplate(
    templateName: string,
    data: Record<string, any>,
  ): Promise<string> {
    const templateContent = await this.getTemplate(templateName);
    const template = handlebars.compile(templateContent);
    return template(data);
  }

  private getSubject(emailType: EmailType, metadata: EmailMetadata): string {
    const subjects = {
      [EmailType.EMAIL_VERIFICATION]: "Verify Your Email - Nepal Climate Hub",
      [EmailType.WELCOME_EMAIL]: "Welcome to Nepal Climate Hub!",
      [EmailType.EMAIL_VERIFIED]:
        "Email Verified Successfully - Nepal Climate Hub",
      [EmailType.PASSWORD_RESET]: "Reset Your Password - Nepal Climate Hub",
      [EmailType.PASSWORD_RESET_SUCCESS]:
        "Password Reset Successful - Nepal Climate Hub",
      [EmailType.ORGANIZATION_VERIFIED]:
        "Your organization is verified - Nepal Climate Hub",
      [EmailType.CERTIFICATE_VERIFICATION]:
        "Your Nepal Climate Hub Certificate Verification Code",
      [EmailType.CLIMATE_PORTFOLIO_REVIEW]:
        "Climate Portfolio review update - Nepal Climate Hub",
      [EmailType.DB_BACKUP]: "Database Backup - Nepal Climate Hub",
    };

    return metadata.subject || subjects[emailType] || "Nepal Climate Hub";
  }

  private getTemplateName(emailType: EmailType): string {
    const templates = {
      [EmailType.EMAIL_VERIFICATION]: "email-verification",
      [EmailType.WELCOME_EMAIL]: "welcome",
      [EmailType.EMAIL_VERIFIED]: "email-verified",
      [EmailType.PASSWORD_RESET]: "password-reset",
      [EmailType.PASSWORD_RESET_SUCCESS]: "password-reset-success",
      [EmailType.ORGANIZATION_VERIFIED]: "organization-verified",
      [EmailType.CERTIFICATE_VERIFICATION]: "certificate-verification",
      [EmailType.CLIMATE_PORTFOLIO_REVIEW]: "climate-portfolio-review",
      [EmailType.DB_BACKUP]: "db-backup",
    };

    return templates[emailType];
  }

  private prepareTemplateData(
    emailType: EmailType,
    metadata: EmailMetadata,
  ): Record<string, any> {
    const baseData = {
      userName: metadata.userName || "User",
      fullName: metadata.fullName || metadata.userName || "User",
      organizationName: metadata.organizationName || "Nepal Climate Hub",
      currentYear: new Date().getFullYear(),
      siteUrl:
        this.configService?.get("urls.baseUrl") ||
        process.env.BASE_URL ||
        process.env.API_BASE_URL,
      frontendBaseUrl:
        this.configService?.get("urls.frontendBaseUrl") ||
        process.env.FRONTEND_BASE_URL,
    };

    switch (emailType) {
      case EmailType.EMAIL_VERIFICATION:
        if (!baseData.siteUrl || !metadata.verificationCode) {
          throw new Error("Verification email needs BASE_URL (the API URL) and a token");
        }
        return {
          ...baseData,
          verificationLink: `${baseData.siteUrl}/auth/verify-email?token=${metadata.verificationCode}`,
        };

      case EmailType.WELCOME_EMAIL:
        return {
          ...baseData,
          loginLink: `${baseData.frontendBaseUrl}/login`,
        };

      case EmailType.EMAIL_VERIFIED:
        return {
          ...baseData,
          dashboardLink: `${baseData.frontendBaseUrl}/dashboard`,
        };

      case EmailType.PASSWORD_RESET:
        return {
          ...baseData,
          resetLink: metadata.resetLink,
          resetCode: metadata.verificationCode,
        };

      case EmailType.PASSWORD_RESET_SUCCESS:
        return {
          ...baseData,
          loginLink: `${baseData.frontendBaseUrl}/sign-in`,
        };

      case EmailType.ORGANIZATION_VERIFIED:
        return {
          ...baseData,
          dashboardLink: `${baseData.frontendBaseUrl}/dashboard`,
          profileLink: `${baseData.frontendBaseUrl}/dashboard/profile`,
        };

      case EmailType.CERTIFICATE_VERIFICATION:
        return {
          ...baseData,
          fullName: metadata.fullName || metadata.userName || "User",
          certificateNumber: metadata.certificateNumber,
          verificationCode: metadata.verificationCode,
          verifyLink: `${baseData.frontendBaseUrl || baseData.siteUrl}/verify?code=${metadata.verificationCode}`,
        };

      case EmailType.CLIMATE_PORTFOLIO_REVIEW:
        return {
          ...baseData,
          portfolioLabel: metadata.portfolioLabel,
          reviewDecision: metadata.reviewDecision,
          reviewMessage: metadata.reviewMessage,
          portfolioLink: `${baseData.frontendBaseUrl}/dashboard/portfolio`,
        };

      case EmailType.DB_BACKUP:
        return {
          ...baseData,
          backupDate: metadata.backupDate || new Date().toLocaleString(),
        };

      default:
        return baseData;
    }
  }

  async sendEmail(
    emailType: EmailType,
    metadata: EmailMetadata,
  ): Promise<boolean> {
    try {
      const client = this.getClient();

      if (!client) {
        return false;
      }

      const templateName = this.getTemplateName(emailType);
      const templateData = this.prepareTemplateData(emailType, metadata);

      const htmlContent = await this.renderTemplate(templateName, templateData);
      const subject = this.getSubject(emailType, metadata);

      const poller = await client.beginSend({
        senderAddress: this.config.senderAddress,
        content: {
          subject,
          html: htmlContent,
        },
        recipients: {
          to: [{ address: metadata.to }],
        },
        attachments: metadata.attachments,
      });

      const result = await poller.pollUntilDone();
      console.log(`Email sent successfully: ${result.id}`);
      return true;
    } catch (error) {
      console.error("Failed to send email:", error);
      return false;
    }
  }

  async verifyConnection(): Promise<boolean> {
    try {
      return !!this.config.connectionString && !!this.config.senderAddress;
    } catch (error) {
      console.error("Azure email connection verification failed:", error);
      return false;
    }
  }
}

// Export singleton instance
const emailService = new EmailService();

// Main function for sending emails - simplified interface
export const sendEmail = async (
  emailType: EmailType,
  metadata: EmailMetadata,
): Promise<{ success: boolean; message: string }> => {
  try {
    const result = await emailService.sendEmail(emailType, metadata);
    return result
      ? { success: true, message: "Email sent successfully" }
      : { success: false, message: "Email provider rejected the message" };
  } catch (error) {
    console.error("Failed to send email:", error);
    return { success: false, message: "Failed to send email" };
  }
};
