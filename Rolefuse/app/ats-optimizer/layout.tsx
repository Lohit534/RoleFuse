import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Free AI Resume Optimizer — Score 90+ on ATS Filters",
  description:
    "Optimize your resume for any job description in under 30 seconds with RoleFuse, the free AI resume optimizer. Match missing ATS keywords, rewrite bullets with measurable impact, and pass Workday, Taleo, and Greenhouse.",
  keywords: [
    "resume optimizer",
    "free resume optimizer",
    "ai resume optimizer",
    "ats resume optimizer",
    "online resume optimizer",
    "resume keyword optimizer",
    "tailor resume to job description",
    "best resume optimizer",
    "rolefuse optimizer",
    "resume keyword matcher",
    "tailor resume with ai",
  ],
  alternates: {
    canonical: "https://rolefuse.in/ats-optimizer",
  },
  openGraph: {
    title: "Free AI Resume Optimizer — Score 90+ on ATS Filters | RoleFuse",
    description:
      "Match job descriptions, fix ATS formatting, and inject required technical keywords in 30 seconds with RoleFuse AI Resume Optimizer.",
    url: "https://rolefuse.in/ats-optimizer",
    siteName: "RoleFuse",
    images: [{ url: "/logo.png", width: 1024, height: 1024, alt: "RoleFuse AI Resume Optimizer" }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Free AI Resume Optimizer — Score 90+ on ATS Filters | RoleFuse",
    description:
      "Optimize your resume against any job description, add missing keywords, and export ATS-ready PDF & DOCX files.",
    images: ["/logo.png"],
  },
};

const optimizerJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "RoleFuse AI Resume Optimizer",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: "https://rolefuse.in/ats-optimizer",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      description:
        "Free AI resume optimizer that tailors your resume to any job description, adds missing ATS keywords, and exports single-column PDF and DOCX files.",
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://rolefuse.in",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Resume Optimizer",
          item: "https://rolefuse.in/ats-optimizer",
        },
      ],
    },
  ],
};

export default function AtsOptimizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(optimizerJsonLd) }}
      />
      {children}
    </>
  );
}
