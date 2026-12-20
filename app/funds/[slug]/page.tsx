import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FundProfileView } from "@/components/profile/fund-profile-view";
import { getFundProfile, getFundSummaries, getLastScan } from "@/lib/funds";

// Pre-build every fund's profile. Other slugs are looked up on request.
export async function generateStaticParams() {
  const funds = await getFundSummaries();
  // Cache Components needs at least one entry; an invalid slug renders not-found.
  return funds.length > 0 ? funds.map((fund) => ({ slug: fund.slug })) : [{ slug: "no-funds-yet" }];
}

export async function generateMetadata({ params }: PageProps<"/funds/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getFundProfile(slug);
  if (!profile) return { title: "Fund not found" };
  return {
    title: profile.name,
    description: (profile.overview.description ?? `Sourced profile of ${profile.name}.`).slice(0, 160),
  };
}

export default async function FundPage({ params }: PageProps<"/funds/[slug]">) {
  const { slug } = await params;
  const [profile, lastScan] = await Promise.all([getFundProfile(slug), getLastScan(slug)]);
  if (!profile) notFound();
  return <FundProfileView profile={profile} lastScan={lastScan} />;
}
