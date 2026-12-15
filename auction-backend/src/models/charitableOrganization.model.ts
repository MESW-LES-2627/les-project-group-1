import { prisma } from "../config/prisma";
import { PAID, donationListingSelect, toDonation } from "./winner.model";

//Public fields returned for charitable organizations.
const defaultSelect = {
  id: true,
  name: true,
  description: true,
  logoUrl: true,
  country: true,
  verified: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicSelect = {
  ...defaultSelect,
  _count: { select: { listings: { where: { status: "verified" } } } },
} as const;

//List, find by ID, create, update and delete the organizations.

export async function listCharitableOrganizations(params: {
  search?: string;
  skip: number;
  take: number;
}) {
  const where = params.search
    ? {
        OR: [
          { name: { contains: params.search, mode: "insensitive" as const } },
          { description: { contains: params.search, mode: "insensitive" as const } },
        ],
      }
    : undefined;

  const [items, total] = await Promise.all([
    prisma.charitableOrganization.findMany({
      where,
      select: defaultSelect,
      orderBy: { id: "asc" },
      skip: params.skip,
      take: params.take,
    }),
    prisma.charitableOrganization.count({ where }),
  ]);

  return { items, total };
}

export async function findById(id: number) {
  return prisma.charitableOrganization.findUnique({
    where: { id },
    select: defaultSelect,
  });
}

/** Only verified organizations can be picked by clubs for an auction. */
export async function findVerifiedById(id: number) {
  return prisma.charitableOrganization.findFirst({
    where: { id, verified: true },
    select: defaultSelect,
  });
}

/** Public list shown on the charities page and to clubs when selecting a cause. */
export async function listVerified() {
  const items = await prisma.charitableOrganization.findMany({
    where: { verified: true },
    select: publicSelect,
    orderBy: { name: "asc" },
  });
  const raised = await findRaisedByCharity(items.map((item) => item.id));
  return items.map(({ _count, ...organization }) => ({
    ...organization,
    auctionCount: _count.listings,
    raised: raised.get(organization.id) ?? 0,
  }));
}

/** One verified charity for its public page. Null if it doesn't exist or isn't verified. */
export async function findPublicById(id: number) {
  const charity = await prisma.charitableOrganization.findFirst({
    where: { id, verified: true },
    select: publicSelect,
  });
  if (!charity) return null;

  const { _count, ...organization } = charity;
  const raised = await findRaisedByCharity([id]);
  return { ...organization, auctionCount: _count.listings, raised: raised.get(id) ?? 0 };
}

/**
 * Money each charity has received, by charity id: the donation share of every paid sale.
 * Sales still awaiting payment or cancelled for non-payment gave nothing yet, so they don't count.
 */
export async function findRaisedByCharity(charityIds: number[]) {
  const cents = new Map<number, number>();
  if (charityIds.length > 0) {
    const sales = await prisma.winner.findMany({
      where: { status: PAID, listing: { charitableOrganizationId: { in: charityIds } } },
      select: {
        winningBid: true,
        listing: { select: { charitableOrganizationId: true, ...donationListingSelect } },
      },
    });
    // Added up in cents so the totals never pick up float errors.
    for (const sale of sales) {
      const charityId = sale.listing?.charitableOrganizationId;
      const donation = toDonation(sale.winningBid.toNumber(), sale.listing);
      if (charityId == null || !donation) continue;
      cents.set(charityId, (cents.get(charityId) ?? 0) + Math.round(donation.amount * 100));
    }
  }
  return new Map([...cents].map(([id, total]) => [id, total / 100]));
}

export async function createCharitableOrganization(data: {
  name: string;
  description?: string;
  logoUrl?: string | null;
  country?: string;
  verified?: boolean;
}) {
  return prisma.charitableOrganization.create({
    data: {
      name: data.name,
      description: data.description ?? "",
      logoUrl: data.logoUrl ?? null,
      country: data.country ?? "",
      verified: data.verified ?? false,
    },
    select: defaultSelect,
  });
}

export async function updateCharitableOrganization(
  id: number,
  data: {
    name?: string;
    description?: string;
    logoUrl?: string | null;
    country?: string;
    verified?: boolean;
  }
) {
  return prisma.charitableOrganization.update({
    where: { id },
    data,
    select: defaultSelect,
  });
}

export async function deleteCharitableOrganization(id: number) {
  await prisma.charitableOrganization.delete({ where: { id } });
}