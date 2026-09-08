import { NextResponse } from "next/server";
import { GetAllPortfolios } from "../../../core/use-cases/GetAllPortfolios";
import { PortfolioRepository } from "../../../infrastructure/repositories/PortfolioRepository";
import { publicErrorMessage } from "../../../lib/publicError";

const portfolioRepository = new PortfolioRepository();
const getAllPortfolios = new GetAllPortfolios(portfolioRepository);

export async function GET() {
  try {
    const portfolios = await getAllPortfolios.execute();

    return NextResponse.json({
      success: true,
      data: portfolios,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, "Unable to load portfolios."),
      },
      { status: 500 }
    );
  }
}