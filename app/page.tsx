import CtaCard from "@/components/landing/CtaCard";
import FAQ from "@/components/landing/FAQ";
import FeaturedProjects from "@/components/landing/FeaturedProjects";
import Features from "@/components/landing/Features";
import Footer from "@/components/landing/Footer";
import Hero from "@/components/landing/Hero";
import Navbar from "@/components/landing/Navbar";
import OpenSource from "@/components/landing/OpenSource";
import Testimonials from "@/components/landing/Testimonials";
import { APP_CONFIG, APP_URL } from "@/lib/constants";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const generateMetadata = async (): Promise<Metadata> => {
  const title = "Find Open Source Projects to Contribute | Ossium";
  const description =
    "Find open source projects to contribute on Ossium. Discover handpicked open-source repos, good first issues, and GSoC orgs. Contribute faster, today.";
  const ogImage = `${APP_URL}${APP_CONFIG.defaultOgImage}`;
  const ogTitle = "Find Open Source Projects to Contribute | Ossium";
  const ogDescription =
    "Discover handpicked open-source projects, good-first issues, and GSoC orgs. Contribute faster without endless GitHub searching.";
  return {
    title,
    description,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: APP_URL,
      siteName: "ossium",
      images: [
        {
          url: ogImage,
          width: 1672,
          height: 941,
          alt: "Ossium open-source discovery homepage shown in a browser window",
        },
      ],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
      creator: "@ossium",
      site: "@ossium",
    },
    alternates: {
      canonical: APP_URL,
    },
    other: {
      "twitter:image": ogImage,
      "twitter:card": "summary_large_image",
      "twitter:url": APP_URL,
      "twitter:domain": "ossium.in",
      "twitter:title": ogTitle,
      "twitter:description": ogDescription,
      "twitter:creator": "@ossium",
      "twitter:site": "@ossium",
      "og:url": APP_URL,
      "og:type": "website",
      "og:title": ogTitle,
      "og:description": ogDescription,
      "og:image": ogImage,
      "og:site_name": "ossium",
      "og:locale": "en_US",
      "application-name": "ossium",
      "msapplication-TileColor": "#000000",
      "theme-color": "#000000",
      author: "Ossium",
      publisher: "ossium",
      copyright: "© Ossium. All rights reserved.",
    },
  };
};

export default function Home() {

  return (
    <div className="relative min-h-screen bg-[#0E0F10] text-[#E5E5E5]">
      {/* LCP preload only on landing — must match Hero product image URL */}
      <link
        rel="preload"
        as="image"
        href="/demo/oss_landingpage_dashboard.png"
        type="image/png"
        fetchPriority="high"
      />
      <Navbar />
      <Hero />
      <FeaturedProjects />
      <Features />
      <Testimonials />
      <OpenSource />
      <FAQ />
      <CtaCard />
      <Footer />
    </div>
  );
}
