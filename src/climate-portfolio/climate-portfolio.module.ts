import { Module } from "@nestjs/common";
import { SharedModule } from "../shared/shared.module";
import { ClimatePortfolioController } from "./controllers/climate-portfolio.controller";
import { ClimatePortfolioService } from "./services/climate-portfolio.service";

@Module({
  imports: [SharedModule],
  controllers: [ClimatePortfolioController],
  providers: [ClimatePortfolioService],
  exports: [ClimatePortfolioService],
})
export class ClimatePortfolioModule {}
