import Container, { SECTION_Y } from "@/components/ui/Container";
import DashedFrame, { DashedEdge } from "@/components/landing/DashedFrame";
import SectionHeading from "@/components/landing/SectionHeading";
import FeaturedProjectBooking from "@/components/landing/FeaturedProjectBooking";
import { FEATURED_PROJECT_TIERS, type FeaturedProjectTier } from "@/lib/featured-project-pricing";
import { db } from "@/lib/db";
import { featuredProjectBooking } from "@/lib/db/schema";
import { and, asc, eq, gt } from "drizzle-orm";
import { Code2, ExternalLink, LockKeyhole, Plus } from "lucide-react";
import Image from "next/image";

type ProjectType = "open-source" | "closed-source";

type FeaturedProject = {
  type: "featured";
  name: string;
  category: string;
  description: string;
  href: string;
  logo?: string | null;
  source: ProjectType;
};

type AvailableSlot = {
  type: "available";
  id: string;
  tier: FeaturedProjectTier;
};

type GridEntry = FeaturedProject | AvailableSlot;

const openSourceRows: {
  label: string;
  placement: string;
  tier: FeaturedProjectTier;
  slotKeys: readonly string[];
}[] = [
  {
    label: "Top row",
    placement: "Highest visibility",
    tier: "oss_top",
    slotKeys: FEATURED_PROJECT_TIERS.oss_top.slotKeys,
  },
  {
    label: "Second row",
    placement: "Featured visibility",
    tier: "oss_second",
    slotKeys: FEATURED_PROJECT_TIERS.oss_second.slotKeys,
  },
];

const mxIcons: FeaturedProject = {
  type: "featured",
  name: "MX Icons",
  category: "React icon library",
  description: "Open-source React icons with lightweight, customizable SVG components.",
  href: "https://github.com/ig-imanish/mx-icons",
  logo: "https://mx-icons.vercel.app/mx-icons.png",
  source: "open-source",
};

const dataSite: FeaturedProject = {
  type: "featured",
  name: "DataSite",
  category: "Website & product analytics",
  description: "Understand traffic, product events, conversions, and site performance in one dashboard.",
  href: "https://datasite.sh",
  logo: "https://docs.datasite.sh/mintlify-assets/_mintlify/favicons/datasite/zB7qEvIsHjQcAoyt/_generated/favicon/android-chrome-192x192.png",
  source: "closed-source",
};

type ActiveBooking = {
  id: string;
  source: string;
  tier: string;
  slotKey: string;
  projectName: string;
  category: string;
  projectUrl: string;
  description: string;
  logoUrl: string | null;
};

async function getActiveBookings(): Promise<ActiveBooking[]> {
  try {
    return await db
      .select({
        id: featuredProjectBooking.id,
        source: featuredProjectBooking.source,
        tier: featuredProjectBooking.tier,
        slotKey: featuredProjectBooking.slotKey,
        projectName: featuredProjectBooking.projectName,
        category: featuredProjectBooking.category,
        projectUrl: featuredProjectBooking.projectUrl,
        description: featuredProjectBooking.description,
        logoUrl: featuredProjectBooking.logoUrl,
      })
      .from(featuredProjectBooking)
      .where(
        and(
          eq(featuredProjectBooking.status, "active"),
          gt(featuredProjectBooking.expiresAt, new Date()),
        ),
      )
      .orderBy(asc(featuredProjectBooking.createdAt));
  } catch (error) {
    console.error("[featured-projects] Could not load paid project placements", error instanceof Error ? error.message : "unknown error");
    return [];
  }
}

function bookingToProject(booking: ActiveBooking): FeaturedProject {
  return {
    type: "featured",
    name: booking.projectName,
    category: booking.category,
    description: booking.description,
    href: booking.projectUrl,
    logo: booking.logoUrl,
    source: booking.source === "open-source" ? "open-source" : "closed-source",
  };
}

function entriesForSlots(
  slotKeys: readonly string[],
  tier: FeaturedProjectTier,
  source: ProjectType,
  activeBookings: ActiveBooking[],
  firstCard?: FeaturedProject,
): GridEntry[] {
  const projectBySlot = new Map<string, FeaturedProject>(
    activeBookings
      .filter((booking) => booking.source === source && booking.tier === tier)
      .map((booking) => [booking.slotKey, bookingToProject(booking)] as const),
  );
  const entries: GridEntry[] = firstCard ? [firstCard] : [];

  for (const slotKey of slotKeys) {
    entries.push(projectBySlot.get(slotKey) || { type: "available", id: slotKey, tier });
  }

  return entries;
}

function FeaturedProjectCard({ project }: { project: FeaturedProject }) {
  const isOpenSource = project.source === "open-source";
  const projectUrl = new URL(project.href);
  const projectLabel =
    projectUrl.hostname === "github.com"
      ? projectUrl.pathname.replace(/^\//, "")
      : projectUrl.hostname;

  return (
    <a
      href={project.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`View ${project.name}, a featured ${isOpenSource ? "open-source" : "closed-source"} project`}
      className="group relative flex min-h-[224px] flex-col p-4 transition-colors duration-200 hover:bg-white/[0.025] focus:outline-none focus-visible:bg-white/[0.025] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#333] bg-[#171819]">
          {project.logo ? (
            <Image
              src={project.logo}
              alt=""
              width={32}
              height={32}
              className="size-7 object-contain"
              unoptimized
            />
          ) : isOpenSource ? (
            <Code2 className="size-[18px] text-neutral-400" aria-hidden />
          ) : (
            <LockKeyhole className="size-[18px] text-neutral-400" aria-hidden />
          )}
        </div>
        <span className="rounded-full border border-[#343434] bg-[#111213] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-neutral-400">
          Featured {isOpenSource ? "OSS" : "project"}
        </span>
      </div>

      <div className="mt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">
          {project.category}
        </p>
        <h4 className="mt-1 text-lg font-semibold tracking-tight text-[#E5E5E5]">
          {project.name}
        </h4>
        <p className="mt-1.5 min-h-10 text-[12px] leading-relaxed text-neutral-400">
          {project.description}
        </p>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
        <span className="font-mono text-[10px] text-neutral-500">
          {projectLabel}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E5E5E5] transition-colors group-hover:text-white">
          Visit project
          <ExternalLink className="size-3" aria-hidden />
        </span>
      </div>
    </a>
  );
}

function AvailableSlotCard({
  price,
  source,
  row,
  tier,
}: {
  price: string;
  source: ProjectType;
  row: string;
  tier: FeaturedProjectTier;
}) {
  const sourceName = source === "open-source" ? "open-source" : "closed-source";

  return (
    <div className="group relative flex min-h-[224px] flex-col p-4 transition-colors duration-200 hover:bg-white/[0.025] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-dashed border-[#3a3a3a] bg-[#151617] text-neutral-400 transition-colors group-hover:border-neutral-500 group-hover:text-white">
          <Plus className="size-[18px]" strokeWidth={1.8} aria-hidden />
        </div>
        <span className="rounded-full border border-[#343434] bg-[#111213] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-neutral-500">
          Available
        </span>
      </div>

      <div className="mt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">
          {sourceName} placement
        </p>
        <h4 className="mt-1 text-lg font-semibold tracking-tight text-[#E5E5E5]">
          Available project slot
        </h4>
        <p className="mt-1.5 min-h-10 text-[12px] leading-relaxed text-neutral-400">
          Reserve this space for your project on the Ossium landing page.
        </p>
      </div>

      <div className="mt-auto flex items-end justify-between gap-3 border-t border-white/[0.07] pt-4">
        <div>
          <p className="font-mono text-sm font-semibold text-white">
            {price}
            <span className="ml-1 text-[10px] font-normal text-neutral-500">
              one-time
            </span>
          </p>
          <p className="mt-0.5 text-[10px] text-neutral-500">30-day placement</p>
        </div>
        <FeaturedProjectBooking tier={tier} source={source} price={price} row={row} />
      </div>
    </div>
  );
}

function ProjectGrid({
  entries,
  price,
  source,
  row,
  tier,
}: {
  entries: GridEntry[];
  price: string;
  source: ProjectType;
  row: string;
  tier: FeaturedProjectTier;
}) {
  return (
    <DashedFrame>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {entries.map((entry, index) => (
          <div className="relative" key={entry.type === "featured" ? entry.href : entry.id}>
            {index > 0 ? <DashedEdge side="top" className="sm:hidden" /> : null}
            {index % 2 === 1 ? (
              <DashedEdge side="left" className="hidden sm:block lg:hidden" />
            ) : null}
            {index >= 2 ? (
              <DashedEdge side="top" className="hidden sm:block lg:hidden" />
            ) : null}
            {index > 0 ? (
              <DashedEdge side="left" className="hidden lg:block" />
            ) : null}
            {entry.type === "featured" ? (
              <FeaturedProjectCard project={entry} />
            ) : (
              <AvailableSlotCard
                price={price}
                source={source}
                row={row}
                tier={tier}
              />
            )}
          </div>
        ))}
      </div>
    </DashedFrame>
  );
}

export default async function FeaturedProjects() {
  const activeBookings = await getActiveBookings();
  const rows = openSourceRows.map((row) => ({
    ...row,
    price: FEATURED_PROJECT_TIERS[row.tier].price,
    entries: entriesForSlots(
      row.slotKeys,
      row.tier,
      "open-source",
      activeBookings,
      row.tier === "oss_top" ? mxIcons : undefined,
    ),
  }));
  const closedSourceEntries = entriesForSlots(
    FEATURED_PROJECT_TIERS.closed_source.slotKeys,
    "closed_source",
    "closed-source",
    activeBookings,
    dataSite,
  );
  return (
    <section
      aria-labelledby="featured-projects-heading"
      className="relative w-full overflow-hidden bg-transparent text-[#E5E5E5]"
    >
      <Container className={`relative ${SECTION_Y}`}>
        <div className="mb-9 flex flex-col items-center text-center sm:mb-11">
          <SectionHeading label="Featured projects" />
          <h2
            id="featured-projects-heading"
            className="max-w-3xl text-balance text-3xl font-bold leading-[1.15] tracking-tight text-white sm:text-4xl md:text-[2.75rem]"
          >
            Projects worth building with.
          </h2>
        </div>

        <div>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-neutral-300">
                <Code2 className="size-4" aria-hidden />
                <h3 className="text-lg font-semibold tracking-tight text-white">
                  Featured open-source projects
                </h3>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            {rows.map((row) => (
              <div key={row.label}>
                <div className="mb-2 flex items-center justify-between gap-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.13em] text-neutral-300">
                      {row.label}
                    </span>
                    <span className="text-[11px] text-neutral-600">
                      {row.placement}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-neutral-400">
                    {row.price}{" "}
                    <span className="text-neutral-600">one-time / slot</span>
                  </span>
                </div>
                <ProjectGrid
                  entries={row.entries}
                  price={row.price}
                  source="open-source"
                  row={row.label}
                  tier={row.tier}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 sm:mt-12">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-neutral-300">
                <LockKeyhole className="size-4" aria-hidden />
                <h3 className="text-lg font-semibold tracking-tight text-white">
                  Featured closed-source projects
                </h3>
              </div>
            </div>
            <span className="font-mono text-[11px] text-neutral-400">
              $49 <span className="text-neutral-600">one-time / slot</span>
            </span>
          </div>
          <ProjectGrid
            entries={closedSourceEntries}
            price={FEATURED_PROJECT_TIERS.closed_source.price}
            source="closed-source"
            row="single-row"
            tier="closed_source"
          />
        </div>

      </Container>
    </section>
  );
}
