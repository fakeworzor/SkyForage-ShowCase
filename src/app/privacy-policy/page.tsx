import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy and cookie disclosures for SkyForage.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-3xl space-y-6 text-sm text-fog leading-relaxed">
      <h1 className="font-pixel text-4xl text-canopy mb-2">Privacy Policy</h1>
      <p className="text-xs text-fog/60 italic mb-6">Last Updated: July 2026</p>

      <section className="space-y-3">
        <h2 className="text-lg font-pixel text-bone">1. Introduction</h2>
        <p>
          At SkyForage (accessible via skyforage.pages.dev and custom domains), the privacy of our visitors is of extreme importance to us. This Privacy Policy document outlines the types of personal information that is received and collected by SkyForage and how it is used.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-pixel text-bone">2. Log Files & Game Data Lookups</h2>
        <p>
          Like many other web applications, SkyForage makes use of log files. The information inside the log files includes internet protocol (IP) addresses, type of browser, Internet Service Provider (ISP), date/time stamp, referring/exit pages, and number of clicks to analyze trends, administer the site, track user&apos;s movement around the site, and gather demographic information. IP addresses and other such information are not linked to any information that is personally identifiable.
        </p>
        <p>
          To display stats and progression weight, this website queries public Minecraft endpoints (Mojang API) and public Hypixel Player Profiles (Hypixel API). All profile lookups are performed dynamically on-demand and pull strictly publicly available game data.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-pixel text-bone">3. Cookies and Web Beacons</h2>
        <p>
          SkyForage uses cookies to store information about visitors&apos; preferences, to record user-specific information on which pages the user accesses or visits, and to personalize or customize our web page content based upon visitors&apos; browser type or other information that the visitor sends via their browser.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-pixel text-bone">4. Third-Party Advertising Partners</h2>
        <p>
          Third-party ad servers or ad networks use technology in their respective advertisements and links that appear on SkyForage, which are sent directly to your browser. They automatically receive your IP address when this occurs. Other technologies (such as cookies, JavaScript, or Web Beacons) may also be used by third-party ad networks to measure the effectiveness of their advertising campaigns and/or to personalize the advertising content that you see.
        </p>
        <p>
          SkyForage has no access to or control over these cookies that are used by third-party advertisers.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-pixel text-bone">5. Third-Party Privacy Policies</h2>
        <p>
          You should consult the respective privacy policies of these third-party ad servers for more detailed information on their practices as well as for instructions about how to opt-out of certain practices. SkyForage&apos;s privacy policy does not apply to, and we cannot control the activities of, such other advertisers or web sites.
        </p>
        <p>
          If you wish to disable cookies, you may do so through your individual browser options. More detailed information about cookie management with specific web browsers can be found at the browsers&apos; respective websites.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-pixel text-bone">6. Consent</h2>
        <p>
          By using our website, you hereby consent to our Privacy Policy and agree to its terms.
        </p>
      </section>
    </div>
  );
}
