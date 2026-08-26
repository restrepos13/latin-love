import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { countryNameForCode } from "../../lib/countries";

const citiesQuerySchema = z.object({
  q: z.string().trim().min(2),
  country: z.string().length(2).optional(),
});

const router = Router();

router.get(
  "/cities",
  asyncHandler(async (req, res) => {
    const { q, country } = citiesQuerySchema.parse(req.query);

    const cities = await prisma.city.findMany({
      where: {
        name: { contains: q, mode: "insensitive" },
        ...(country ? { countryCode: country.toUpperCase() } : {}),
      },
      orderBy: { population: "desc" },
      take: 10,
    });

    res.json(
      cities.map((city) => ({
        id: city.id,
        name: city.name,
        countryCode: city.countryCode,
        countryName: countryNameForCode(city.countryCode) ?? city.countryCode,
        lat: city.lat,
        lng: city.lng,
      }))
    );
  })
);

export default router;
